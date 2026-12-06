import { Link, useParams } from "react-router-dom";

import { useAuth } from "@/hooks/auth.ts";
import { usePageHeader } from "@/hooks/page_header.ts";

import "./style.css";
import ProfileHead from "./components/profile-head";
import ProfilePuzzles from "./components/profile-puzzles";
import { useProfile } from "./hooks/use_profile.ts";
import { useProfilePuzzles } from "./hooks/use_profile_puzzles.ts";

/** A creator's public page: bio, follower counts, a Follow button and their published puzzles. All text is plain text. */
export default function ProfilePage() {
    const { name = "" } = useParams();
    const { status } = useAuth();
    usePageHeader(name ? `@${name}` : undefined);
    const { current, busy, toggle } = useProfile(name, status);
    const browse = useProfilePuzzles(name);

    if (!current)
        return (
            <p className="profile-status" role="status">
                Loading…
            </p>
        );
    if (current.problem === "notfound") {
        return (
            <div className="profile-page">
                <h1>No such creator</h1>
                <p>
                    There is no user called {name}. <Link to="/puzzles">Browse puzzles</Link>
                </p>
            </div>
        );
    }
    if (current.problem === "offline") {
        return (
            <div className="profile-page">
                <h1>{name}</h1>
                <p role="status">Cannot reach the server, so this profile cannot be shown. Try again later.</p>
            </div>
        );
    }
    if (!current.profile) {
        return (
            <div className="profile-page">
                <h1>{name}</h1>
                <p role="alert">The server could not show this profile: {current.message}</p>
            </div>
        );
    }
    const profile = current.profile;

    return (
        <div className="profile-page">
            <ProfileHead profile={profile} signedIn={status === "signed-in"} busy={busy} onToggleFollow={toggle} />
            <ProfilePuzzles username={profile.username} browse={browse} />
        </div>
    );
}
