import { mkdtemp, mkdir, rm } from "node:fs/promises"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { validatePublicUrl } from "../../server/security/network"
import {
  ensureInsideRoot,
  renderFileTemplate,
  sanitizeFilename,
} from "../../server/security/paths"

let root: string

beforeEach(async () => {
  await mkdir(path.join(process.cwd(), ".tmp-pnpm"), { recursive: true })
  root = await mkdtemp(path.join(process.cwd(), ".tmp-pnpm", "wavevault-test-"))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe("filesystem safety", () => {
  it("keeps resolved files inside the selected storage root", async () => {
    await mkdir(path.join(root, "Artist"), { recursive: true })
    await expect(ensureInsideRoot(root, path.join("Artist", "track.mp3"))).resolves.toBe(
      path.join(root, "Artist", "track.mp3")
    )
  })

  it("rejects traversal outside the storage root", async () => {
    await expect(ensureInsideRoot(root, "../outside.mp3")).rejects.toMatchObject({
      code: "UNSAFE_PATH",
    })
  })

  it("sanitizes names that are unsafe on Windows", () => {
    expect(sanitizeFilename("CON")).toBe("_CON")
    expect(sanitizeFilename(" ../A:B? ")).toBe(".._A_B_")
    expect(sanitizeFilename("x".repeat(300))).toHaveLength(180)
  })

  it("renders templates as a single safe filename", () => {
    expect(
      renderFileTemplate("{artist} - {title}", {
        artist: "AC/DC",
        title: "Question?",
      })
    ).toBe("AC_DC - Question_")
  })
})

describe("public URL validation", () => {
  it("rejects loopback targets", async () => {
    await expect(validatePublicUrl("http://127.0.0.1/media.mp3")).rejects.toMatchObject(
      { code: "UNSAFE_URL" }
    )
  })

  it("rejects non-web protocols", async () => {
    await expect(validatePublicUrl("file:///C:/music/track.mp3")).rejects.toMatchObject(
      { code: "INVALID_URL" }
    )
  })

  it("rejects URLs with embedded credentials before network lookup", async () => {
    await expect(
      validatePublicUrl("https://name:password@example.com/track.mp3")
    ).rejects.toMatchObject({ code: "INVALID_URL" })
  })
})
