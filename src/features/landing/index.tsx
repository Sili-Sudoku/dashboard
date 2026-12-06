// The page stylesheet comes first, so the rules of the components win when two rules are equal.
import "./style.css";

import Closer from "./components/closer";
import Footer from "./components/footer";
import Hero from "./components/hero";
import Manifesto from "./components/manifesto";
import Roadmap from "./components/roadmap";

export default function Landing() {
    return (
        <div className="landing">
            <Hero />
            <Manifesto />
            <Roadmap />
            <Closer />
            <Footer />
        </div>
    );
}
