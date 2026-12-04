"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import logoDark from "../assets/zweitstimme_logo_dark.svg";
import logoLight from "../assets/zweitstimme_logo.svg";
import classes from "./navbar.module.css";

// Keep in sync with the nav height in navbar.module.css.
const NAV_HEIGHT = 56;

export function Navbar() {
    const pathname = usePathname();
    // Start transparent so the first paint over the hero doesn't flash a bar.
    const [overHero, setOverHero] = useState(true);

    useEffect(() => {
        let hero: HTMLElement | null = null;
        let frame = 0;
        let attempts = 0;

        const update = () => {
            if (!hero) hero = document.getElementById("hero");
            if (!hero) {
                // The page can stream in after the layout's navbar, so keep
                // looking instead of giving up on the first (empty) render.
                if (attempts++ < 180) frame = requestAnimationFrame(update);
                return;
            }
            // Overlay while the hero still sits behind the nav; once it has
            // scrolled past, switch to the classical solid bar.
            setOverHero(hero.getBoundingClientRect().bottom > NAV_HEIGHT);
        };

        update();
        window.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("scroll", update);
            window.removeEventListener("resize", update);
        };
    }, [pathname]);

    return (
        <>
            <header className={classes.nav} data-over-hero={overHero || undefined}>
                <div className={classes.inner}>
                    <Link href="/" className={classes.brand} aria-label="Zweitstimme — home">
                        <Image
                            src={logoDark}
                            alt="Zweitstimme"
                            className={`${classes.logo} ${classes.logoDark}`}
                            priority
                        />
                        <Image
                            src={logoLight}
                            alt=""
                            aria-hidden
                            className={`${classes.logo} ${classes.logoLight}`}
                        />
                    </Link>

                    <nav aria-label="Main">
                        <Link href="/about" className={classes.link}>
                            About
                        </Link>
                    </nav>
                </div>
            </header>
            <div className={classes.spacer} aria-hidden />
        </>
    );
}
