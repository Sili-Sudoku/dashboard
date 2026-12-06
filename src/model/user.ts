/** The signed-in account. The shape follows contract/openapi.yaml (generated from scripts/contract/openapi.ts). */

export interface User {
    username: string;
    /** Only in your own account. */
    email?: string;
    /** Plain text, at most 500 characters. */
    bio: string;
    createdAt: string;
    isAdmin: boolean;
}
