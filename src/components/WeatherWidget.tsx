import React, { useEffect, useState } from 'react';
import { 
  Sun, 
  CloudSun, 
  Cloud, 
  CloudFog, 
  CloudRain, 
  CloudLightning,
  Wind,
  Droplets,
  Loader2
} from 'lucide-react';

interface WeatherData {
  temperature: number;
  condition: string;
  weatherCode: number;
  humidity: number;
  windSpeed: number;
  isLive: boolean;
}

interface Props {
  lat: number;
  lng: number;
  fallbackTemp: string;
  fallbackCondition: string;
  className?: string;
  align?: 'left' | 'right';
}

// In-memory cache to prevent redundant API calls
const weatherCache = new Map<string, { data: WeatherData; timestamp: number }>();
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

export const WeatherWidget: React.FC<Props> = ({
  lat,
  lng,
  fallbackTemp,
  fallbackCondition,
  className = '',
  align = 'right'
}) => {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [showDetails, setShowDetails] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;

    // Check cache first
    const cached = weatherCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      setWeather(cached.data);
      setLoading(false);
      return;
    }

    const fetchWeather = async () => {
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('Weather API error');
        const json = await res.json();

        if (isMounted && json.current) {
          const code = json.current.weather_code ?? 0;
          let cond = 'Cerah';
          if (code === 1 || code === 2) cond = 'Cerah Berawan';
          else if (code === 3) cond = 'Berawan';
          else if (code === 45 || code === 48) cond = 'Berkabut';
          else if (code >= 51 && code <= 67) cond = 'Hujan';
          else if (code >= 80 && code <= 82) cond = 'Hujan';
          else if (code >= 95) cond = 'Hujan Petir';

          const data: WeatherData = {
            temperature: Math.round(json.current.temperature_2m),
            condition: cond,
            weatherCode: code,
            humidity: Math.round(json.current.relative_humidity_2m || 0),
            windSpeed: Math.round(json.current.wind_speed_10m || 0),
            isLive: true
          };

          weatherCache.set(cacheKey, { data, timestamp: Date.now() });
          setWeather(data);
          setLoading(false);
        }
      } catch (err) {
        if (isMounted) {
          // Graceful fallback from preset destination weather
          const parsedTemp = parseInt(fallbackTemp.replace(/[^0-9]/g, '')) || 24;
          setWeather({
            temperature: parsedTemp,
            condition: fallbackCondition,
            weatherCode: 1,
            humidity: 65,
            windSpeed: 8,
            isLive: false
          });
          setLoading(false);
        }
      }
    };

    fetchWeather();

    return () => {
      isMounted = false;
    };
  }, [lat, lng, fallbackTemp, fallbackCondition]);

  const getWeatherIcon = (code: number, size = 'w-3.5 h-3.5') => {
    if (code === 0) return <Sun className={`${size} text-amber-500 shrink-0`} />;
    if (code === 1 || code === 2) return <CloudSun className={`${size} text-amber-600 shrink-0`} />;
    if (code === 3) return <Cloud className={`${size} text-slate-500 shrink-0`} />;
    if (code === 45 || code === 48) return <CloudFog className={`${size} text-slate-400 shrink-0`} />;
    if (code >= 95) return <CloudLightning className={`${size} text-indigo-500 shrink-0`} />;
    return <CloudRain className={`${size} text-sky-500 shrink-0`} />;
  };

  if (loading) {
    return (
      <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-400 ${className}`}>
        <Loader2 className="w-3 h-3 animate-spin text-slate-400" />
        <span>Memuat cuaca…</span>
      </div>
    );
  }

  if (!weather) return null;

  return (
    <div 
      className={`relative inline-block ${className}`}
      onMouseEnter={() => setShowDetails(true)}
      onMouseLeave={() => setShowDetails(false)}
      onClick={(e) => {
        e.stopPropagation();
        setShowDetails((prev) => !prev);
      }}
    >
      {/* Compact Badge on Card */}
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F4F1EA] border border-[#E5DFD5] text-[11px] font-medium text-slate-700 shadow-xs cursor-help transition-all hover:bg-white hover:border-[#D0C8BB]">
        {getWeatherIcon(weather.weatherCode)}
        <span className="font-bold text-slate-900 font-mono">
          {weather.temperature}°C
        </span>
        <span className="text-slate-300">·</span>
        <span className="truncate max-w-[90px]">{weather.condition}</span>
      </div>

      {/* Popover Hover Tooltip with Meteorological Details */}
      {showDetails && (
        <div className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} bottom-full mb-1.5 z-30 w-48 rounded-xl bg-slate-900 text-white p-2.5 shadow-xl border border-slate-800 text-[11px] space-y-1.5 pointer-events-none animate-in fade-in zoom-in-95 duration-150`}>
          <div className="flex items-center justify-between pb-1 border-b border-white/10 font-bold">
            <span className="flex items-center gap-1">
              {getWeatherIcon(weather.weatherCode, 'w-3 h-3')}
              <span>Cuaca Saat Ini</span>
            </span>
            <span className="text-emerald-400 font-mono text-[10px]">
              {weather.isLive ? 'LIVE' : 'PERKIRAAN'}
            </span>
          </div>

          <div className="flex justify-between text-slate-300">
            <span className="flex items-center gap-1">
              <Droplets className="w-3 h-3 text-sky-400" />
              <span>Kelembapan</span>
            </span>
            <span className="font-mono font-semibold text-white">{weather.humidity}%</span>
          </div>

          <div className="flex justify-between text-slate-300">
            <span className="flex items-center gap-1">
              <Wind className="w-3 h-3 text-emerald-400" />
              <span>Kecepatan Angin</span>
            </span>
            <span className="font-mono font-semibold text-white">{weather.windSpeed} km/jam</span>
          </div>

          <div className="pt-1 border-t border-white/10 text-[9px] text-slate-400">
            Sumber: Open-Meteo Weather API
          </div>
        </div>
      )}
    </div>
  );
};
