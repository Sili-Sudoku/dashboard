import { useEffect, useState } from "react";

import { ApiError, describeError, isOffline } from "@/services/fetch.ts";
import * as communityApi from "@/services/community.ts";
import type { Profile } from "@/model/profile.ts";
import { toast } from "@/components/ui/toast/toast.ts";

type Loaded = { name: string; profile?: Profile; problem?: "notfound" | "offline" | "error"; message?: string };

/** The profile of one creator, and the follow action. `current` is empty while the profile loads. `status` is the sign-in state. */
export function useProfile(name: string, status: string) {
    const [loaded, setLoaded] = useState<Loaded>();
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const abort = new AbortController();
        communityApi.getProfile(name, abort.signal).then(
            (profile) => setLoaded({ name, profile }),
            (err: unknown) => {
                if (abort.signal.aborted) return;
                if (err instanceof ApiError && err.status === 404) setLoaded({ name, problem: "notfound" });
                else if (isOffline(err)) setLoaded({ name, problem: "offline" });
                else setLoaded({ name, problem: "error", message: describeError(err) });
            },
        );
        return () => abort.abort();
        // Sign-in changes whether "followed" is known, so ask again.
    }, [name, status]);

    const current = loaded?.name === name ? loaded : undefined;

    const toggle = () => {
        const profile = current?.profile;
        if (!profile) return;
        setBusy(true);
        (profile.followed ? communityApi.unfollow(profile.username) : communityApi.follow(profile.username)).then(
            () => {
                setLoaded({
                    name,
                    profile: {
                        ...profile,
                        followed: !profile.followed,
                        followers: profile.followers + (profile.followed ? -1 : 1),
                    },
                });
                setBusy(false);
            },
            (err: unknown) => {
                setBusy(false);
                toast(describeError(err), { kind: "error", key: "follow" });
            },
        );
    };

    return { current, busy, toggle };
}
