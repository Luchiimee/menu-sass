'use client';

import IceCreamMenu from './ice/IceCreamMenu';

// "Gelato": diseño oscuro en grilla para heladerías (armador de helado por kilo + menú propio).
export default function HeladeriaGrid(props: any) {
  return <IceCreamMenu variant="grid" {...props} />;
}
