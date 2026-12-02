import 'react';

declare module 'react' {
  // Custom properties set inline by components.
  interface CSSProperties {
    '--hue'?: number;
  }
}
