import React, { useCallback, useEffect, useRef, useState } from "react";

export type ResizableDividerProps = {
  splitRatio: number;
  minRatio?: number;
  maxRatio?: number;
  onResize?: (splitRatio: number) => void;
};

export function ResizableDivider(props: ResizableDividerProps) {
  const { splitRatio, minRatio = 0.4, maxRatio = 0.7, onResize } = props;
  const [isDragging, setIsDragging] = useState(false);
  const startXRef = useRef(0);
  const startRatioRef = useRef(splitRatio);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) {
        return;
      }
      const divider = dividerRef.current;
      if (!divider) {
        return;
      }
      const parent = divider.parentElement;
      if (!parent) {
        return;
      }
      const containerWidth = parent.getBoundingClientRect().width;
      const deltaX = e.clientX - startXRef.current;
      const deltaRatio = deltaX / containerWidth;
      let nextRatio = startRatioRef.current + deltaRatio;
      nextRatio = Math.max(minRatio, Math.min(maxRatio, nextRatio));
      onResize?.(nextRatio);
    },
    [isDragging, minRatio, maxRatio, onResize],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (!isDragging) {
      return;
    }
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp, isDragging]);

  const dividerRef = useRef<HTMLDivElement | null>(null);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsDragging(true);
    startXRef.current = e.clientX;
    startRatioRef.current = splitRatio;
    e.preventDefault();
  };

  return (
    <div
      ref={dividerRef}
      className={isDragging ? "dragging" : undefined}
      style={{
        width: 4,
        cursor: "col-resize",
        background: "var(--border, #333)",
        transition: "background 150ms ease-out",
        flexShrink: 0,
        position: "relative",
      }}
      onMouseDown={handleMouseDown}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: -4,
          right: -4,
          bottom: 0,
        }}
      ></div>
    </div>
  );
}
