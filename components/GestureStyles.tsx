'use client';

export default function GestureStyles() {
  return (
    <style jsx global>{`
      .swipe-wrap {
        touch-action: pan-y;
        user-select: none;
        -webkit-user-select: none;
      }
    `}</style>
  );
}