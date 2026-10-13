"use client";

import dynamic from "next/dynamic";

/**
 * The sidebar as its own lazily loaded chunk, for the root not-found page.
 *
 * That boundary is part of every route's module graph, so a static import of
 * `Navbar` there put the sidebar's code into the initial scripts of every
 * page — the landing and the exam shells included, which never draw it. The
 * split has to happen in a client file: `next/dynamic` in a Server Component
 * still lists the client module's chunks with the route.
 */
const LazyNavbar = dynamic(() => import("./Navbar"));

export default LazyNavbar;
