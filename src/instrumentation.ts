export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startIndexing } = await import('./vault-index/index-service');
    try {
      await startIndexing();
    } catch (error) {
      // The app still starts, so the desk can explain what is missing instead of a blank failure.
      console.error('[tiroir] index startup failed:', error instanceof Error ? error.message : error);
    }
  }
}
