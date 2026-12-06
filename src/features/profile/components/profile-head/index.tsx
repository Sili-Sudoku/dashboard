import { Link } from "react-router-dom";

import type { Profile } from "@/model/profile.ts";
import Button from "@/components/ui/button/index.tsx";

import "./style.css";

interface Props {
    profile: Profile;
    signedIn: boolean;
    busy: boolean;
    onToggleFollow: () => void;
}

/** The name, the counts, the bio, and the Follow button (or the link to sign in, or to edit the bio). */
export default function ProfileHead({ profile, signedIn, busy, onToggleFollow }: Props) {
    return (
        <header className="profile-head">
            <h1>{profile.username}</h1>
            <p className="profile-counts">
                {profile.followers} {profile.followers === 1 ? "follower" : "followers"} · following {profile.following}{" "}
                · joined {new Date(profile.createdAt).toLocaleDateString()}
            </p>
            {profile.bio && <p className="profile-bio">{profile.bio}</p>}
            {profile.me ? (
                <p>
                    <Link to="/account">Edit your bio</Link>
                </p>
            ) : signedIn ? (
                <Button
                    size="sm"
                    type="button"
                    disabled={busy}
                    aria-pressed={profile.followed}
                    onClick={onToggleFollow}
                >
                    {profile.followed ? "Following" : "Follow"}
                </Button>
            ) : (
                <p>
                    <Link to="/login" state={{ from: `/u/${profile.username}` }}>
                        Sign in
                    </Link>{" "}
                    to follow {profile.username}.
                </p>
            )}
        </header>
    );
}
