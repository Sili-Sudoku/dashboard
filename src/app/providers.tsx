import { BrowserRouter } from "react-router-dom";
import type { PropsWithChildren } from "react";

import { AuthProvider } from "@/hooks/auth_provider.tsx";

const Providers = ({ children }: PropsWithChildren) => {
    return (
        <BrowserRouter>
            <AuthProvider>{children}</AuthProvider>
        </BrowserRouter>
    );
};

export default Providers;
