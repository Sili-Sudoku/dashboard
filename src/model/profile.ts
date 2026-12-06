/** A creator profile. The shape follows contract/openapi.yaml. */

export interface Profile {
    username: string;
    /** Plain text from a stranger. Render it as text only. */
    bio: string;
    createdAt: string;
    followers: number;
    following: number;
    /** You follow this creator. */
    followed: boolean;
    /** This is you. */
    me: boolean;
}
