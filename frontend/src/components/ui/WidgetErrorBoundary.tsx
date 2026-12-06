import React from 'react';
import { EmptyState } from './EmptyState';
import { PrimaryButton } from './Buttons';

interface WidgetErrorBoundaryProps {
  title?: string;
  children: React.ReactNode;
}

interface WidgetErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class WidgetErrorBoundary extends React.Component<
  WidgetErrorBoundaryProps,
  WidgetErrorBoundaryState
> {
  constructor(props: WidgetErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): WidgetErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected widget error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <EmptyState
          title={this.props.title || 'This section ran into an error'}
          description={this.state.message}
          action={
            <PrimaryButton
              size="sm"
              onClick={() => this.setState({ hasError: false, message: '' })}
            >
              Try Again
            </PrimaryButton>
          }
        />
      );
    }
    return this.props.children;
  }
}
