"use client";

import Image from "next/image";
import Link from "next/link";
import logoDark from "../assets/zweitstimme_logo_dark.svg";
import logoLight from "../assets/zweitstimme_logo.svg";
import classes from "./navbar.module.css";

export function Navbar() {
    return (
        <>
            <header className={classes.nav}>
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
