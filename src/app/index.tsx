import AppRouter from "@/app/router.tsx";
import Providers from "@/app/providers.tsx";

import "@/styles/tokens.css";
import "@/styles/base.css";

export default function App() {
    return (
        <Providers>
            <AppRouter />
        </Providers>
    );
}
