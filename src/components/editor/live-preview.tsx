"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCvStore } from "@/lib/cv/store";
import { sampleResume } from "@/lib/cv/types";
import { ResumePreview, PAGE_WIDTH } from "@/templates/preview/resume-preview";

export function LivePreview() {
  const data = useCvStore((s) => s.data);
  const templateId = useCvStore((s) => s.templateId);
  const accentColor = useCvStore((s) => s.accentColor);

  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const available = el.clientWidth - 32; // padding allowance
      setScale(Math.max(0.1, Math.min(1, available / PAGE_WIDTH)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Show a sample only until the draft contains real data.
  const placeholder = useMemo(() => sampleResume(), []);

  if (!data.header) return null;

  return (
    <div ref={containerRef} className="flex justify-center overflow-auto px-4 py-6 sm:py-8">
      <div style={{ width: PAGE_WIDTH, zoom: scale }}>
        <ResumePreview
          data={data}
          templateId={templateId}
          accentColor={accentColor}
          placeholder={placeholder}
        />
      </div>
    </div>
  );
}
