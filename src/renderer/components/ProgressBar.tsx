import React from 'react';
import type { InstallationProgress, InstallationStage } from '../../shared/types';

interface ProgressBarProps {
  progress: InstallationProgress;
}

const STAGE_LABELS: Record<InstallationStage, string> = {
  downloading: 'İndiriliyor',
  'verifying-hash': 'Hash Doğrulanıyor',
  'verifying-signature': 'İmza Doğrulanıyor',
  'creating-backup': 'Yedek Oluşturuluyor',
  'creating-restore-point': 'Geri Yükleme Noktası Oluşturuluyor',
  installing: 'Yükleniyor',
  'verifying-installation': 'Yükleme Doğrulanıyor',
  completed: 'Tamamlandı',
  'rolling-back': 'Geri Alınıyor',
  failed: 'Başarısız',
};

const STAGE_ICONS: Record<InstallationStage, string> = {
  downloading: '⬇️',
  'verifying-hash': '🔐',
  'verifying-signature': '✍️',
  'creating-backup': '💾',
  'creating-restore-point': '📍',
  installing: '⚙️',
  'verifying-installation': '✅',
  completed: '🎉',
  'rolling-back': '↩️',
  failed: '❌',
};

export function ProgressBar({ progress }: ProgressBarProps) {
  const { stage, progress: percent, message } = progress;

  const getProgressColor = (): string => {
    switch (stage) {
      case 'completed':
        return 'bg-green-500';
      case 'failed':
      case 'rolling-back':
        return 'bg-red-500';
      default:
        return 'bg-primary-500';
    }
  };

  const getBackgroundColor = (): string => {
    switch (stage) {
      case 'completed':
        return 'bg-green-500/20';
      case 'failed':
      case 'rolling-back':
        return 'bg-red-500/20';
      default:
        return 'bg-dark-100';
    }
  };

  return (
    <div className="space-y-3">
      {/* Stage indicator */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">{STAGE_ICONS[stage]}</span>
          <span className="font-medium text-white">{STAGE_LABELS[stage]}</span>
        </div>
        <span className="text-sm text-gray-400">{percent}%</span>
      </div>

      {/* Progress bar */}
      <div className={`h-2 rounded-full overflow-hidden ${getBackgroundColor()}`}>
        <div
          className={`h-full rounded-full transition-all duration-300 ${getProgressColor()} ${
            stage !== 'completed' && stage !== 'failed' ? 'progress-pulse' : ''
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* Message */}
      <p className="text-sm text-gray-400">{message}</p>

      {/* Steps indicator */}
      <div className="flex items-center gap-2 pt-2">
        <StepDot active={percent >= 0} completed={percent > 10} label="İndir" />
        <StepLine completed={percent > 10} />
        <StepDot active={percent >= 60} completed={percent > 70} label="Doğrula" />
        <StepLine completed={percent > 70} />
        <StepDot active={percent >= 70} completed={percent > 80} label="Yedekle" />
        <StepLine completed={percent > 80} />
        <StepDot active={percent >= 80} completed={percent > 95} label="Yükle" />
        <StepLine completed={percent > 95} />
        <StepDot active={percent >= 95} completed={percent === 100} label="Bitir" />
      </div>
    </div>
  );
}

interface StepDotProps {
  active: boolean;
  completed: boolean;
  label: string;
}

function StepDot({ active, completed, label }: StepDotProps) {
  return (
    <div className="flex flex-col items-center">
      <div
        className={`w-3 h-3 rounded-full transition-all duration-300 ${
          completed
            ? 'bg-green-500'
            : active
            ? 'bg-primary-500'
            : 'bg-gray-600'
        }`}
      />
      <span className="text-xs text-gray-500 mt-1">{label}</span>
    </div>
  );
}

function StepLine({ completed }: { completed: boolean }) {
  return (
    <div
      className={`flex-1 h-0.5 -mt-5 transition-all duration-300 ${
        completed ? 'bg-green-500' : 'bg-gray-600'
      }`}
    />
  );
}
