import type { ReactElement } from 'react';

export interface HelloProps {
  name: string;
}

export function Hello({ name }: HelloProps): ReactElement {
  return <h1>Hello, {name}</h1>;
}
