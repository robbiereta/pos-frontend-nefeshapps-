import React from 'react';
import { Outlet, useParams } from 'react-router-dom';
import StoreLayout from '../../components/store/StoreLayout.jsx';

// Envolvente común de las rutas públicas: toma el slug de la URL, monta el
// layout del storefront y deja que cada página salga por el Outlet. Ninguna de
// estas rutas pasa por ProtectedRoute ni dibuja NavbarModern.
export default function StoreShell() {
  const { slug } = useParams();
  return <StoreLayout slug={slug}><Outlet /></StoreLayout>;
}
