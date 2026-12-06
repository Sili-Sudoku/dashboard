import { LogOut, User as UserIcon, UserCog, History } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";

import { toast } from "@/components/ui/toast/toast.ts";
import { useAuth } from "@/hooks/auth.ts";
import { OverflowMenu, type MenuItem } from "@/components/ui/overflow-menu/index.tsx";

/** The last item of the header. Signed out it is one quiet link, so the header is as it was. */
export function AccountMenu() {
    const { status, user, logOut } = useAuth();
    const navigate = useNavigate();

    if (status !== "signed-in" || !user) {
        return <NavLink to="/login">Sign in</NavLink>;
    }
    const items: MenuItem[] = [
        { label: "Profile", icon: <UserIcon size={14} />, onSelect: () => void navigate(`/u/${user.username}`) },
        { label: "My history", icon: <History size={14} />, onSelect: () => void navigate("/history") },
        { label: "Account", icon: <UserCog size={14} />, onSelect: () => void navigate("/account") },
        {
            label: "Sign out",
            icon: <LogOut size={14} />,
            onSelect: () => void logOut().then(() => toast("Signed out.", { kind: "info", key: "auth" })),
        },
    ];
    return <OverflowMenu label="Account menu" text={user.username} items={items} flat />;
}
