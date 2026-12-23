// Reads one secret by its 1Password reference (`op://<vault>/<item>/<field>`). It returns null when the value cannot be
// had (the `op` CLI is not installed, is locked, or has no such item), so a caller can name what is missing instead of
// failing with a spawn error.

export interface SecretReader {
	read(reference: string): string | null;
}
