"use client";

import Image from "next/image";
import Link from "next/link";
import logo from "../assets/zweitstimme_logo.svg";
import classes from "./navbar.module.css";

export function Navbar() {
    return (
        <>
            <header className={classes.nav}>
                <div className={classes.inner}>
                    <Link href="/" className={classes.brand} aria-label="Zweitstimme — home">
                        <Image src={logo} alt="Zweitstimme" className={classes.logo} priority />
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
