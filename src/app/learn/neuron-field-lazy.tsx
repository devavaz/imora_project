"use client";

import dynamic from "next/dynamic";

const NeuronField = dynamic(() => import("./neuron-field"), { ssr: false });

export default function NeuronFieldLazy() {
  return <NeuronField />;
}
