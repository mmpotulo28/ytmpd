export function getMediaMimeType(fileName: string) {
  const extension = fileName.toLowerCase().split(".").pop()
  const types: Record<string, string> = {
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    mp4: "audio/mp4",
    aac: "audio/aac",
    wav: "audio/wav",
    flac: "audio/flac",
    ogg: "audio/ogg",
    oga: "audio/ogg",
    opus: "audio/ogg",
    webm: "audio/webm",
  }
  return types[extension ?? ""] ?? "application/octet-stream"
}
