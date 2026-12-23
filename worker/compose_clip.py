#!/usr/bin/env python3
"""
클립 스튜디오 v1 — 무음 9:16 MP4 + 대본 텍스트 → 완성 클립 MP4 (초안)

사무실 PC (JEONYOUNGWOO-FU / Windows / Python 3.12.8 / FFmpeg 9.1) 기준으로 작성한
실제 합성 스크립트입니다. 전부 무료 도구(edge-tts + FFmpeg)만 사용합니다.

■ 준비 (최초 1회, 사무실 PC)
    py -m pip install edge-tts

■ 사용 예 (PowerShell / CMD)
    py worker\\compose_clip.py --video inputs\\silent_9x16.mp4 --text-file inputs\\script.txt --out outputs\\clip_01.mp4

    py worker\\compose_clip.py --video inputs\\silent_9x16.mp4 ^
        --text "오늘도 진심을 담는 가게 이야기. 단골 손님이 친구를 데려오는 진짜 이유입니다." ^
        --out outputs\\clip_02.mp4

    :: 음성·속도 바꾸기 (기본: ko-KR-SunHiNeural, +10%)
    py worker\\compose_clip.py --video in.mp4 --text-file script.txt --out out.mp4 ^
        --voice ko-KR-InJoonNeural --rate "+15%"

    :: FFmpeg가 PATH에 없으면 경로 직접 지정
    py worker\\compose_clip.py --video in.mp4 --text-file script.txt --out out.mp4 ^
        --ffmpeg "C:\\ffmpeg\\bin\\ffmpeg.exe" --ffprobe "C:\\ffmpeg\\bin\\ffprobe.exe"

■ 동작 순서
    1) edge-tts 로 대본 텍스트 → 한국어 음성(MP3) 생성 (기본 ko-KR-SunHiNeural, rate="+10%")
    2) ffprobe 로 원본 영상·음성 길이 측정
    3) ffmpeg 로 음성 길이에 맞춰 영상 길이 조정
         - 영상이 짧으면 반복(-stream_loop -1), 길면 잘라냄
         - -af loudnorm=I=-16 (TP=-1.5, LRA=11) 음량 정규화
         - H.264(yuv420p, faststart) + AAC 48kHz 스테레오 MP4 저장
    4) 결과 파일 존재·길이·해상도 검증 후 요약 출력

■ 앱 큐(backend/Code.gs)와 연결할 때
    GET  ?action=queue&status=queued  → 요청의 requestId / story(대본) 확인
    POST update_status { "requestId": ..., "status": "processing" }
    이 스크립트로 합성 → 결과 MP4를 공개 주소에 업로드
    POST update_status { "requestId": ..., "status": "done", "mp4Url": "...", "caption": "...", "videoDurationSec": ... }
    실패 시 status "error" + workerNote
"""

from __future__ import annotations

import argparse
import asyncio
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Sequence

__version__ = "v1.0"

DEFAULT_VOICE = "ko-KR-SunHiNeural"
DEFAULT_RATE = "+10%"
DEFAULT_LOUDNORM = "loudnorm=I=-16:TP=-1.5:LRA=11"


class ClipStudioError(RuntimeError):
    """사용자가 읽고 바로 고칠 수 있는 오류 메시지용 예외."""


def _ensure_utf8_stdio() -> None:
    """Windows 콘솔(cp949)에서도 한글 로그가 깨지지 않게 UTF-8로 맞춘다."""
    for stream in (sys.stdout, sys.stderr):
        try:
            if hasattr(stream, "reconfigure"):
                stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


def _resolve_tool(explicit: str, default_name: str, option: str) -> str:
    """실행 파일 경로/이름을 확인한다."""
    candidate = (explicit or "").strip() or default_name
    if Path(candidate).is_file():
        return candidate
    found = shutil.which(candidate)
    if found:
        return found
    if candidate == default_name:
        raise ClipStudioError(
            f"{default_name}를 찾을 수 없어요. FFmpeg를 PATH에 추가하거나 {option} 경로를 지정해 주세요."
        )
    raise ClipStudioError(f"{option} 경로에서 {default_name}를 찾을 수 없어요: {candidate}")


def _run(cmd: Sequence[str], *, what: str) -> subprocess.CompletedProcess[str]:
    try:
        proc = subprocess.run(
            list(cmd),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
    except FileNotFoundError as exc:
        raise ClipStudioError(f"{what} 실행 파일을 찾을 수 없어요: {cmd[0]}") from exc
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()
        if len(detail) > 1000:
            detail = detail[-1000:]
        raise ClipStudioError(f"{what} 실패 (exit {proc.returncode}): {detail}")
    return proc


def probe_media(path: str | Path, ffprobe: str = "ffprobe") -> dict[str, Any]:
    """ffprobe로 길이·해상도·스트림 유무를 읽는다."""
    media_path = Path(path)
    if not media_path.is_file():
        raise ClipStudioError(f"파일이 없어요: {media_path}")
    tool = _resolve_tool(ffprobe, "ffprobe", "--ffprobe")
    proc = _run(
        [
            tool,
            "-v", "error",
            "-print_format", "json",
            "-show_format",
            "-show_streams",
            str(media_path),
        ],
        what="ffprobe",
    )
    try:
        data = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError as exc:
        raise ClipStudioError("ffprobe 결과를 해석하지 못했어요.") from exc

    streams = data.get("streams") or []
    fmt = data.get("format") or {}
    video_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    duration_values: list[float] = []
    for raw in [fmt.get("duration")] + [s.get("duration") for s in streams]:
        if raw is None or str(raw).strip() in ("", "N/A"):
            continue
        try:
            duration_values.append(float(raw))
        except (TypeError, ValueError):
            pass
    duration = max(duration_values) if duration_values else 0.0

    return {
        "path": str(media_path),
        "duration": duration,
        "width": int(video_stream.get("width") or 0) if video_stream else 0,
        "height": int(video_stream.get("height") or 0) if video_stream else 0,
        "has_video": video_stream is not None,
        "has_audio": audio_stream is not None,
    }


def load_script_text(text: str | None, text_file: str | None) -> str:
    """--text 또는 --text-file에서 대본을 읽어 빈 줄을 정리한다."""
    if text_file:
        path = Path(text_file).expanduser()
        if not path.is_file():
            raise ClipStudioError(f"대본 파일이 없어요: {path}")
        raw = path.read_text(encoding="utf-8-sig")
    elif text is not None:
        raw = text
    else:
        raise ClipStudioError("대본이 필요해요. --text 또는 --text-file을 지정해 주세요.")

    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    lines: list[str] = []
    prev_blank = True
    for line in raw.split("\n"):
        line = line.strip()
        if line == "":
            if not prev_blank:
                lines.append("")
            prev_blank = True
        else:
            lines.append(line)
            prev_blank = False
    cleaned = "\n".join(lines).strip()
    if not cleaned:
        raise ClipStudioError("대본 텍스트가 비어 있어요.")
    return cleaned


async def _save_tts(text: str, out_path: Path, voice: str, rate: str) -> None:
    import edge_tts  # 지연 import: 없을 때 친절한 안내를 위해

    communicate = edge_tts.Communicate(text, voice=voice, rate=rate)
    await communicate.save(str(out_path))


def synthesize_voice(
    text: str,
    out_path: str | Path,
    voice: str = DEFAULT_VOICE,
    rate: str = DEFAULT_RATE,
) -> Path:
    """edge-tts로 대본을 MP3 음성으로 만든다."""
    try:
        import edge_tts  # noqa: F401
    except ImportError as exc:
        raise ClipStudioError(
            "edge-tts 패키지가 없어요. 먼저 `py -m pip install edge-tts`를 실행해 주세요."
        ) from exc

    voice_name = (voice or "").strip() or DEFAULT_VOICE
    rate_value = (rate or "").strip() or DEFAULT_RATE
    destination = Path(out_path)
    destination.parent.mkdir(parents=True, exist_ok=True)

    try:
        asyncio.run(_save_tts(text, destination, voice_name, rate_value))
    except Exception as exc:  # 네트워크·voice 이름 오류 등
        raise ClipStudioError(f"edge-tts 음성 생성 실패: {exc}") from exc

    if not destination.is_file() or destination.stat().st_size == 0:
        raise ClipStudioError("edge-tts가 빈 파일을 만들었어요. 네트워크 연결과 voice 이름을 확인해 주세요.")
    return destination


def _ffmpeg_command(
    ffmpeg: str,
    video_path: Path,
    audio_path: Path,
    out_path: Path,
    target_duration: float,
    loop_video: bool,
) -> list[str]:
    cmd: list[str] = [ffmpeg, "-y", "-hide_banner", "-loglevel", "error"]
    if loop_video:
        # 짧은 무음 영상은 소리 길이만큼 반복해서 채운다.
        cmd += ["-stream_loop", "-1"]
    cmd += ["-i", str(video_path), "-i", str(audio_path)]
    cmd += [
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-t", f"{target_duration:.3f}",
        "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "20",
        "-pix_fmt", "yuv420p",
        "-af", DEFAULT_LOUDNORM,
        "-c:a", "aac",
        "-b:a", "128k",
        "-ar", "48000",
        "-ac", "2",
        "-movflags", "+faststart",
        "-shortest",
        str(out_path),
    ]
    return cmd


def compose_clip(
    silent_video: str | Path,
    text: str,
    output: str | Path,
    *,
    voice: str = DEFAULT_VOICE,
    rate: str = DEFAULT_RATE,
    ffmpeg: str = "ffmpeg",
    ffprobe: str = "ffprobe",
    keep_temp: bool = False,
) -> dict[str, Any]:
    """
    무음 9:16 MP4 + 대본 텍스트 → 음성 길이에 맞춘 완성 MP4.

    반환값: 결과 요약 dict (output, audio_sec, source_video_sec, output_sec, width, height,
    looped_video, voice, rate, script_chars, temp_dir)
    """
    video_path = Path(silent_video).expanduser().resolve()
    out_path = Path(output).expanduser().resolve()
    if not video_path.is_file():
        raise ClipStudioError(f"원본 무음 영상이 없어요: {video_path}")
    if out_path == video_path:
        raise ClipStudioError("출력 경로가 원본 영상과 같아요. 다른 파일 이름을 지정해 주세요.")

    script_text = (text or "").strip()
    if not script_text:
        raise ClipStudioError("대본 텍스트가 비어 있어요.")

    ffmpeg_bin = _resolve_tool(ffmpeg, "ffmpeg", "--ffmpeg")
    ffprobe_bin = _resolve_tool(ffprobe, "ffprobe", "--ffprobe")

    source_info = probe_media(video_path, ffprobe_bin)
    if not source_info["has_video"] or source_info["duration"] <= 0:
        raise ClipStudioError("원본 파일에서 영상 스트림을 찾지 못했어요. 무음 9:16 MP4인지 확인해 주세요.")

    out_path.parent.mkdir(parents=True, exist_ok=True)

    work_dir: Path | None = None
    temp_ctx: tempfile.TemporaryDirectory[str] | None = None
    if keep_temp:
        work_dir = Path(tempfile.mkdtemp(prefix="clip_studio_"))
    else:
        temp_ctx = tempfile.TemporaryDirectory(prefix="clip_studio_")
        work_dir = Path(temp_ctx.name)

    try:
        voice_path = work_dir / "voice.mp3"
        synthesize_voice(script_text, voice_path, voice=voice, rate=rate)
        audio_info = probe_media(voice_path, ffprobe_bin)
        if audio_info["duration"] <= 0:
            raise ClipStudioError("생성된 음성의 길이를 읽지 못했어요.")

        target = float(audio_info["duration"])
        loop_video = float(source_info["duration"]) + 0.05 < target

        cmd = _ffmpeg_command(
            ffmpeg=ffmpeg_bin,
            video_path=video_path,
            audio_path=voice_path,
            out_path=out_path,
            target_duration=target,
            loop_video=loop_video,
        )
        _run(cmd, what="ffmpeg 합성")

        if not out_path.is_file() or out_path.stat().st_size == 0:
            raise ClipStudioError("ffmpeg가 결과 파일을 만들지 못했어요.")
        result_info = probe_media(out_path, ffprobe_bin)

        return {
            "output": str(out_path),
            "voice": (voice or "").strip() or DEFAULT_VOICE,
            "rate": (rate or "").strip() or DEFAULT_RATE,
            "script_chars": len(script_text),
            "source_video_sec": round(float(source_info["duration"]), 3),
            "audio_sec": round(target, 3),
            "output_sec": round(float(result_info["duration"]), 3),
            "width": result_info["width"],
            "height": result_info["height"],
            "looped_video": loop_video,
            "temp_dir": str(work_dir) if keep_temp else "",
        }
    finally:
        if temp_ctx is not None:
            temp_ctx.cleanup()


def _default_output(video: str) -> str:
    p = Path(video).expanduser()
    return str(p.with_name(p.stem + "_clip.mp4"))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="compose_clip.py",
        description="무음 9:16 MP4 + 대본 텍스트 → edge-tts 음성 + FFmpeg 합성 클립 MP4 (0원 도구)",
    )
    parser.add_argument("--video", required=True, help="무음 9:16 MP4 원본 경로")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--text", help="대본 텍스트 (직접 입력)")
    group.add_argument("--text-file", help="대본 텍스트 파일 경로 (UTF-8, BOM 허용)")
    parser.add_argument("--out", help="결과 MP4 경로 (기본: <원본이름>_clip.mp4)")
    parser.add_argument("--voice", default=DEFAULT_VOICE, help=f"edge-tts 음성 이름 (기본: {DEFAULT_VOICE})")
    parser.add_argument("--rate", default=DEFAULT_RATE, help=f"말하기 속도 (기본: {DEFAULT_RATE.replace('%', '%%')})")
    parser.add_argument("--ffmpeg", default="ffmpeg", help="ffmpeg 실행 파일 경로/이름 (기본: PATH의 ffmpeg)")
    parser.add_argument("--ffprobe", default="ffprobe", help="ffprobe 실행 파일 경로/이름 (기본: PATH의 ffprobe)")
    parser.add_argument("--keep-temp", action="store_true", help="임시 음성 파일 폴더를 지우지 않고 경로 출력 (디버그)")
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    _ensure_utf8_stdio()
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        text = load_script_text(args.text, args.text_file)
        output = args.out or _default_output(args.video)
        result = compose_clip(
            args.video,
            text,
            output,
            voice=args.voice,
            rate=args.rate,
            ffmpeg=args.ffmpeg,
            ffprobe=args.ffprobe,
            keep_temp=bool(args.keep_temp),
        )
    except ClipStudioError as exc:
        print(f"[오류] {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("[중단] 사용자가 취소했어요.", file=sys.stderr)
        return 130

    print("✅ 클립 합성 완료")
    print(f"  - 결과 파일: {result['output']}")
    print(f"  - 음성: {result['voice']} ({result['rate']}), {result['audio_sec']:.2f}초")
    print(
        f"  - 원본 영상: {result['source_video_sec']:.2f}초"
        + (" → 짧아서 반복 사용" if result["looped_video"] else "")
    )
    print(f"  - 결과: {result['output_sec']:.2f}초, {result['width']}x{result['height']}")
    if result.get("temp_dir"):
        print(f"  - 임시 폴더 유지: {result['temp_dir']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
