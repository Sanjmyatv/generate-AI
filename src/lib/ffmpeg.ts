import { spawn } from "node:child_process";
import ffmpegPath from "ffmpeg-static";

/** Runs the bundled ffmpeg with `args`; rejects with its error output if it fails or runs past `timeoutMs`. */
export function runFfmpeg(args: string[], timeoutMs = 120_000) {
  return new Promise<void>((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error("ffmpeg is not available on this server"));
    const child = spawn(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += String(d).slice(0, 2000)));
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("ffmpeg took too long"));
    }, timeoutMs);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg failed (${code}): ${stderr.trim().slice(0, 300)}`));
    });
  });
}

/** Width and height of the first picture stream in a video or image file, read from ffmpeg's description of it. */
export function probeSize(path: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error("ffmpeg is not available on this server"));
    // With no output file ffmpeg only describes the input (and exits with an error code, which is expected).
    const child = spawn(ffmpegPath, ["-hide_banner", "-i", path], { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += String(d)));
    child.on("error", reject);
    child.on("close", () => {
      const m = /Stream #.*Video:.*?(\d{2,5})x(\d{2,5})/.exec(stderr);
      if (m) resolve({ width: Number(m[1]), height: Number(m[2]) });
      else reject(new Error("could not read the picture size"));
    });
  });
}

export interface VideoInfo {
  width: number;
  height: number;
  /** Seconds, or null when ffmpeg does not say. */
  duration: number | null;
  /** e.g. "h264", "hevc". */
  codec: string;
  /** e.g. "yuv420p", "yuv420p10le". */
  pixelFormat: string;
}

/** Reads what a video file is, from ffmpeg's description of it. */
export function probeVideo(path: string) {
  return new Promise<VideoInfo>((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error("ffmpeg is not available on this server"));
    const child = spawn(ffmpegPath, ["-hide_banner", "-i", path], { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += String(d)));
    child.on("error", reject);
    child.on("close", () => {
      const video = /Stream #.*Video: (\w+)[^,]*, (\w+)[^,]*?(?:\([^)]*\))?, (\d{2,5})x(\d{2,5})/.exec(stderr);
      const time = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
      if (!video) return reject(new Error("could not read the video"));
      resolve({
        codec: video[1],
        pixelFormat: video[2],
        width: Number(video[3]),
        height: Number(video[4]),
        duration: time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : null,
      });
    });
  });
}
