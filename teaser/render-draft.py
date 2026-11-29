"""Render the editable storyboard as a captioned review cut on macOS."""

import json
import re
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent
WIDTH = 1280
HEIGHT = 720
FONT = "/System/Library/Fonts/Avenir Next.ttc"


def command(*args, **kwargs):
    return subprocess.run(args, check=True, text=True, **kwargs).stdout


def stamp(seconds):
    millis = round(seconds * 1000)
    mins, millis = divmod(millis, 60_000)
    secs, millis = divmod(millis, 1000)
    return f"00:{mins:02}:{secs:02}.{millis:03}"


def lines(draw, text, font, width):
    result = [""]
    for word in text.split():
        candidate = " ".join(filter(None, (result[-1], word)))
        if draw.textlength(candidate, font=font) > width and result[-1]:
            result.append(word)
        else:
            result[-1] = candidate
    return result


def slide(section, reveal, path):
    image = Image.new("RGB", (WIDTH, HEIGHT), "#211537")
    draw = ImageDraw.Draw(image)
    title = ImageFont.truetype(FONT, 62, index=5)
    body = ImageFont.truetype(FONT, 33)
    label = ImageFont.truetype(FONT, 24)
    draw.text((84, 65), "NAKHODA / RESEARCH TEASER", font=label, fill="#d7b9ff")
    y = 125
    for line in lines(draw, section["title"], title, 1100):
        draw.text((84, y), line, font=title, fill="#f9f7ff")
        y += 72
    y += 30
    for offset, item in enumerate(section["visual"][:reveal]):
        draw.ellipse((85, y + 15, 99, y + 29), fill="#80deca")
        for line in lines(draw, item, body, 1040):
            draw.text((120, y), line, font=body, fill="#e8def6")
            y += 41
        y += 18
    if section.get("editorial"):
        draw.text((84, HEIGHT - 130), "Draft segment awaiting author-approved measurements", font=label, fill="#fbd290")
    image.save(path)


def main():
    sections = json.loads((ROOT / "script.json").read_text())
    captions = ["WEBVTT", ""]
    with tempfile.TemporaryDirectory() as directory:
        work = Path(directory)
        video_frames = []
        audio_parts = []
        for index, section in enumerate(sections):
            length = section["end"] - section["start"]
            start = section["start"]
            sentences = re.findall(r"[^.!?]+[.!?]", section["narration"])
            for reveal in range(1, len(section["visual"]) + 1):
                frame = work / f"slide-{index}-{reveal}.png"
                slide(section, reveal, frame)
                hold = 2 if reveal < len(section["visual"]) else length - 2 * (reveal - 1)
                video_frames.extend((f"file '{frame}'", f"duration {hold}"))
            clips = []
            for offset, sentence in enumerate(sentences):
                voice = work / f"voice-{index}-{offset}.aiff"
                command("say", "-v", "Samantha", "-r", "180", "-o", voice, sentence.strip())
                seconds = float(command("ffprobe", "-v", "error", "-show_entries", "format=duration",
                                        "-of", "default=nw=1:nk=1", voice, capture_output=True))
                clips.append((voice, sentence.strip(), seconds))
            speed = max(1, sum(seconds for _, _, seconds in clips) / (length - 1))
            for offset, (voice, sentence, seconds) in enumerate(clips):
                end = min(section["end"], start + seconds / speed)
                captions.extend((f"{stamp(start)} --> {stamp(end)}", sentence, ""))
                start = end
                wave = work / f"voice-{index}-{offset}.wav"
                command("ffmpeg", "-loglevel", "error", "-i", voice, "-af", f"atempo={speed}",
                        "-ar", "48000", "-ac", "1", wave)
                audio_parts.append(f"file '{wave}'")
            silence = work / f"padding-{index}.wav"
            command("ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono",
                    "-t", str(max(0.05, section["end"] - start)), silence)
            audio_parts.append(f"file '{silence}'")
        video_frames.append(video_frames[-2])
        video = work / "video.txt"
        audio = work / "audio.txt"
        video.write_text("\n".join(video_frames) + "\n")
        audio.write_text("\n".join(audio_parts) + "\n")
        vtt = ROOT / "captions.vtt"
        vtt.write_text("\n".join(captions) + "\n")
        command("ffmpeg", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", video,
                "-f", "concat", "-safe", "0", "-i", audio, "-i", vtt, "-t", str(sections[-1]["end"]),
                "-vf", "fps=24,format=yuv420p", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-c:s", "mov_text", "-movflags", "+faststart", ROOT / "review-cut.mp4")


if __name__ == "__main__":
    main()
