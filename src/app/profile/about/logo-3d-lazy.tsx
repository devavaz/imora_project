"use client";

import dynamic from "next/dynamic";

const Logo3D = dynamic(() => import("./logo-3d"), { ssr: false });

export default function Logo3DLazy() {
  return <Logo3D />;
}
