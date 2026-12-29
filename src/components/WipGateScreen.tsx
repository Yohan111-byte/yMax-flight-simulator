import React from 'react';

const WIP_HERO_IMAGE =
  '/assets/aistudio/White_Blue_and_Grey_Modern_Startup_Pitch_Deck_Presentation_75d7c6e0.png';

/**
 * Full-viewport Work-in-Progress launch gate displayed on app startup.
 * Intentionally contains zero controls, text overlays, or shortcut hints.
 */
export const WipGateScreen: React.FC = () => {
  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-[#d7dde2] select-none overflow-hidden"
      role="img"
      aria-label="yMax flight simulator — Work in progress"
    >
      <img
        src={WIP_HERO_IMAGE}
        alt="yMax flight simulator — Work in progress"
        draggable={false}
        className="w-full h-full object-contain object-center"
      />
    </div>
  );
};
