import React, { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import GlobeScene from '../globe/scene/GlobeScene';
import HudTopBar from '../globe/hud/HudTopBar';
import HudSidePanel from '../globe/hud/HudSidePanel';
import HudBottomBar from '../globe/hud/HudBottomBar';
import { useGlobePageState } from '../globe/useGlobePageState';

const Globe = () => {
  const {
    data,
    loading,
    error,
    liveTime,
    viewMode,
    setViewMode,
    showMagnetosphere,
    setShowMagnetosphere,
    stormForecast,
    magnetopauseDistance,
  } = useGlobePageState();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-3.5rem)] bg-black">
        <div className="text-zinc-500 text-xs font-mono uppercase tracking-wider animate-pulse">
          Initializing Globe...
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-3.5rem)] bg-black">
        <div className="text-red-400 text-xs font-mono uppercase tracking-wider">{error}</div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-3.5rem)] bg-black overflow-hidden select-none">
      <Canvas
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        dpr={[1, 2]}
        camera={{ fov: 45, near: 0.1, far: 500 }}
        style={{ background: '#000000' }}
      >
        <Suspense fallback={null}>
          <GlobeScene
            data={data}
            viewMode={viewMode}
            showMagnetosphere={showMagnetosphere}
            stormForecast={stormForecast}
          />
        </Suspense>
      </Canvas>

      <HudTopBar
        data={data}
        liveTime={liveTime}
        magnetopauseDistance={magnetopauseDistance}
        stormForecast={stormForecast}
      />
      <HudSidePanel
        data={data}
        viewMode={viewMode}
        setViewMode={setViewMode}
        showMagnetosphere={showMagnetosphere}
        setShowMagnetosphere={setShowMagnetosphere}
        magnetopauseDistance={magnetopauseDistance}
        stormForecast={stormForecast}
      />
      <HudBottomBar data={data} />
    </div>
  );
};

export default Globe;