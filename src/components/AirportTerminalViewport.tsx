import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { AirportData, AirportZoneId, LiveryConfig, WeatherState } from '../types/flight';
import { TerminalGateConfig } from '../data/terminalGates';
import {
  AirportTerminalWorld,
  TerminalFlightBoardRow,
  TerminalInteractionPrompt,
} from '../sim/airportTerminalScene';

export interface AirportTerminalViewportHandle {
  teleportToZone: (zone: AirportZoneId) => void;
  teleportToGate: (gateName: string) => void;
  triggerPromptAction: (prompt: TerminalInteractionPrompt) => void;
  setTouchMove: (x: number, y: number) => void;
}

interface AirportTerminalViewportProps {
  airport: AirportData;
  livery: LiveryConfig;
  gates: TerminalGateConfig[];
  departures: TerminalFlightBoardRow[];
  activeFlightNumber: string;
  activeAirline: string;
  activeDestination: string;
  activeGate: string;
  boardingReady: boolean;
  weather: WeatherState;
  onZoneChange: (zone: AirportZoneId) => void;
  onPromptChange: (prompt: TerminalInteractionPrompt | null) => void;
  onInteract: (prompt: TerminalInteractionPrompt) => void;
  onPositionUpdate: (x: number, z: number, yaw: number) => void;
}

export const AirportTerminalViewport = forwardRef<
  AirportTerminalViewportHandle,
  AirportTerminalViewportProps
>(
  (
    {
      airport,
      livery,
      gates,
      departures,
      activeFlightNumber,
      activeAirline,
      activeDestination,
      activeGate,
      boardingReady,
      weather,
      onZoneChange,
      onPromptChange,
      onInteract,
      onPositionUpdate,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const worldRef = useRef<AirportTerminalWorld | null>(null);

    const callbacksRef = useRef({
      onZoneChange,
      onPromptChange,
      onInteract,
      onPositionUpdate,
    });
    callbacksRef.current = {
      onZoneChange,
      onPromptChange,
      onInteract,
      onPositionUpdate,
    };

    useImperativeHandle(ref, () => ({
      teleportToZone: (zone: AirportZoneId) => {
        worldRef.current?.teleportToZone(zone);
      },
      teleportToGate: (gateName: string) => {
        worldRef.current?.teleportToGate(gateName);
      },
      triggerPromptAction: (prompt: TerminalInteractionPrompt) => {
        worldRef.current?.triggerPromptAction(prompt);
      },
      setTouchMove: (x: number, y: number) => {
        worldRef.current?.setTouchMove(x, y);
      },
    }));

    // Mount AirportTerminalWorld once per airport session
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const world = new AirportTerminalWorld(container, airport, livery, gates, {
        onZoneChange: (z) => callbacksRef.current.onZoneChange(z),
        onPromptChange: (p) => callbacksRef.current.onPromptChange(p),
        onInteract: (p) => callbacksRef.current.onInteract(p),
        onPositionUpdate: (x, z, yaw) => callbacksRef.current.onPositionUpdate(x, z, yaw),
      });
      worldRef.current = world;

      return () => {
        world.dispose();
        worldRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [airport.icao]);

    // Sync live Departure/Arrival FIDS boards & Passenger AI boarding mobilization
    useEffect(() => {
      worldRef.current?.updateFlightBoards(
        airport,
        departures,
        activeFlightNumber,
        activeAirline,
        activeDestination,
        activeGate,
        boardingReady
      );
    }, [
      airport,
      departures,
      activeFlightNumber,
      activeAirline,
      activeDestination,
      activeGate,
      boardingReady,
    ]);

    useEffect(() => {
      worldRef.current?.updateWeather(weather);
    }, [weather]);

    return (
      <div
        ref={containerRef}
        className="relative w-full h-full overflow-hidden bg-slate-900 select-none cursor-grab active:cursor-grabbing"
      />
    );
  }
);

AirportTerminalViewport.displayName = 'AirportTerminalViewport';
