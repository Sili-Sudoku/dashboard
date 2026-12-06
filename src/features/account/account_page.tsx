import { Link, Navigate } from "react-router-dom";

import { useAuth } from "@/hooks/auth.ts";
import { usePageHeader } from "@/hooks/page_header.ts";

import BioSection from "./components/bio-section";
import ClaimSection from "./components/claim-section";
import DeleteAccount from "./components/delete-account";
import "./style.css";

export default function AccountPage() {
    const { status, user } = useAuth();
    usePageHeader("Account");

    if (status === "checking") return null;
    if (status === "signed-out" || !user) {
        return <Navigate to="/login" state={{ from: "/account" }} replace />;
    }

    return (
        <div className="auth-page">
            <h1>Account</h1>
            <dl className="auth-facts">
                <dt>Username</dt>
                <dd>{user.username}</dd>
                <dt>Email</dt>
                <dd>{user.email ?? "none"}</dd>
                <dt>Joined</dt>
                <dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
            </dl>
            <p>
                <Link to={`/u/${user.username}`}>Your public profile</Link>
            </p>

            <BioSection />

            <ClaimSection />

            <DeleteAccount />
        </div>
    );
}
