import React from 'react';
import type { MasteryStatus } from '../types';
import { MasteryBadge } from './ui/MasteryBadge';

interface StatusBadgeProps {
  status: MasteryStatus | string;
  showIcon?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, showIcon = true }) => {
  return <MasteryBadge status={status} showDot={showIcon} />;
};
