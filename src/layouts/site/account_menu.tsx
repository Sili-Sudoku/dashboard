import { CircleUserRound, LogOut, User as UserIcon, UserCog, History } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";

import { toast } from "@/components/ui/toast/toast.ts";
import { useAuth } from "@/hooks/auth.ts";
import { OverflowMenu, type MenuItem } from "@/components/ui/overflow-menu/index.tsx";

/** The last item of the header. Signed out it is one quiet link. Signed in it is a person icon, with the name in the menu. */
export function AccountMenu() {
    const { status, user, logOut } = useAuth();
    const navigate = useNavigate();

    if (status !== "signed-in" || !user) {
        return <NavLink to="/login">Sign in</NavLink>;
    }
    const items: MenuItem[] = [
        // The trigger is an icon, so the menu says who is signed in.
        { label: user.username, icon: <CircleUserRound size={14} />, info: true, onSelect: () => undefined },
        { label: "Profile", icon: <UserIcon size={14} />, onSelect: () => void navigate(`/u/${user.username}`) },
        { label: "My history", icon: <History size={14} />, onSelect: () => void navigate("/history") },
        { label: "Account", icon: <UserCog size={14} />, onSelect: () => void navigate("/account") },
        {
            label: "Sign out",
            icon: <LogOut size={14} />,
            onSelect: () => void logOut().then(() => toast("Signed out.", { kind: "info", key: "auth" })),
        },
    ];
    return (
        <OverflowMenu
            label="Account menu"
            title={user.username}
            icon={<CircleUserRound size={20} />}
            items={items}
            flat
        />
    );
}
