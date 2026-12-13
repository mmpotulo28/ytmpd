export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { bootstrapWaveVault } = await import("./server/bootstrap")
    await bootstrapWaveVault()
  }
}
