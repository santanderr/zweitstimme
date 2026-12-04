"use client";

import { IconArrowDownRight } from "@tabler/icons-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import poster from "../assets/hero-flag-poster.jpg";
import GermanyMapOutline from "./GermanyMapOutline";
import classes from "./hero.module.css";
import { useLenis } from "lenis/react";


const VIDEOS = [
    "/hero/14360477_3840_2160_25fps.mp4",
    "/hero/14933557_3840_2160_24fps.mp4",
    "/hero/15475445_3840_2160_60fps.mp4",
    "/hero/15932800_3840_2160_24fps.mp4",
    "/hero/16413481_3840_2160_24fps.mp4",
    "/hero/16621764_3840_2160_30fps.mp4",
    "/hero/3565974-hd_1920_1080_25fps.mp4",
    "/hero/4922982-uhd_3840_2160_24fps.mp4",
];

const CYCLE_MS = 1500;



export default function Hero() {
    const ref = useRef<HTMLElement>(null);
    const reduceMotion = useReducedMotion();
    const [showVideo, setShowVideo] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [videoIndex, setVideoIndex] = useState(0);
    const lenis = useLenis();


    useEffect(() => {
        const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
        const mobile = window.matchMedia("(max-width: 48em)").matches;
        setIsMobile(mobile);
        setShowVideo(!mobile && !connection?.saveData);
    }, []);

    useEffect(() => {
        if (!showVideo || VIDEOS.length < 2) return;
        const id = window.setInterval(() => {
            setVideoIndex((current) => (current + 1) % VIDEOS.length);
        }, CYCLE_MS);
        return () => window.clearInterval(id);
    }, [showVideo]);

    const { scrollYProgress } = useScroll({
        target: ref,
        offset: ["start start", "end start"],
    });

    const disableParallax = reduceMotion || isMobile;
    const videoY = useTransform(scrollYProgress, [0, 1], ["0%", disableParallax ? "0%" : "20%"]);
    const mapX = useTransform(scrollYProgress, [0, 1], ["0%", disableParallax ? "0%" : "-25%"]);
    const mapScale = useTransform(scrollYProgress, [0, 1], [1, disableParallax ? 1 : 1.15]);
    const mapOpacity = useTransform(scrollYProgress, [0, 0.9], [1, disableParallax ? 1 : 0.85]);
    const textY = useTransform(scrollYProgress, [0, 1], ["0%", disableParallax ? "0%" : "-8%"]);
    const textOpacity = useTransform(scrollYProgress, [0, 0.75], [1, disableParallax ? 1 : 0]);

    function scrollToMap() {
        const target = document.getElementById("election-map");
        if (!target) return;
        if (lenis) lenis.scrollTo(target, { duration: 1.4 });
        else target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }

    return (
        <section ref={ref} id="hero" className={classes.hero} aria-label="Introduction">
            <div className={classes.backdrop}>
            <div className={classes.media} aria-hidden>
                <motion.div className={classes.videoWrap} style={{ y: videoY }}>
                    {showVideo ? (
                        <video
                            key={VIDEOS[videoIndex]}
                            className={classes.video}
                            src={VIDEOS[videoIndex]}
                            autoPlay
                            muted
                            playsInline
                            preload="auto"
                        />
                    ) : (
                        <Image
                            className={classes.video}
                            src={poster}
                            alt=""
                            fill
                            sizes="100vw"
                            priority
                        />
                    )}
                </motion.div>
                <div className={classes.overlay} />
                <div className={classes.overlayLeft} />
            </div>

            <div className={classes.content}>
                <motion.div className={classes.copy} style={{ y: textY, opacity: textOpacity }}>
                    <h1 className={classes.title}>
                        German Elections,
                        <br />
                        mapped.
                    </h1>
                    <p className={classes.lead}>
                        This site display all electon result from 1949 till today &mdash; and maybe even coming elections.
                    </p>
                    <button type="button" className={classes.cta} onClick={scrollToMap}>
                        <span>Take a look</span>
                        <IconArrowDownRight size={20} stroke={1.5} aria-hidden />
                    </button>
                </motion.div>

                <motion.div
                    className={classes.mapWrap}
                    aria-hidden
                    style={{ x: mapX, scale: mapScale, opacity: mapOpacity }}
                >
                    <GermanyMapOutline className={classes.map} />
                </motion.div>
            </div>
            </div>
        </section>
    );
}
