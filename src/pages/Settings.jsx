import { useState, useEffect } from 'react';
import { userService } from '../services/api';
import { obtenerEstadoCsd, subirCsd } from '../services/csdService';
import { useToast } from '../components/ui/Toast.jsx';
import { resolveRole } from '../hooks/useCurrentUser';
import Button from '../components/ui/Button';
import './Settings.css';

export default function Settings() {
  const [activeTab, setActiveTab] = useState('profile');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const toast = useToast();

  // User profile state
  const [user, setUser] = useState(null);
  const [userForm, setUserForm] = useState({
    fullName: '',
    rfc: ''
  });

  // Emisor config state
  const [emisorForm, setEmisorForm] = useState({
    rfc: '',
    nombre: '',
    nombreComercial: '',
    regimenFiscal: '',
    codigoPostal: '',
    emailFacturacion: '',
    telefonoFacturacion: '',
    calle: '',
    numeroExterior: '',
    numeroInterior: '',
    colonia: '',
    ciudad: '',
    estado: '',
    pais: 'México',
    receiptMessage: '¡Gracias por su compra!',
    receiptWidth: '58mm'
  });

  const [swInfo, setSwInfo] = useState(null);
  const [swResponse, setSwResponse] = useState(null);

  // CSD interno state
  const [csdEstado, setCsdEstado] = useState(null);
  const [csdCargando, setCsdCargando] = useState(false);
  const [csdSubiendo, setCsdSubiendo] = useState(false);
  const [csdCerFile, setCsdCerFile] = useState(null);
  const [csdKeyFile, setCsdKeyFile] = useState(null);
  const [csdPassword, setCsdPassword] = useState('');

  // Tienda en línea
  const [storeForm, setStoreForm] = useState({
    slug: '',
    publicUrl: '',
    activa: false,
    nombre: '',
    descripcion: '',
    logoUrl: '',
    entrega: { pickup: true, envio: false },
  });
  const [storeLoading, setStoreLoading] = useState(false);
  const [storeSaving, setStoreSaving] = useState(false);

  // Cargar datos al montar
  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      setLoading(true);
      const response = await userService.getCurrentUser();
      const userData = response.data.user;

      setUser(userData);
      setUserForm({
        fullName: userData.fullName || '',
        rfc: userData.rfc || ''
      });

      // Cargar emisor config con sw_config
      try {
        const emisorResponse = await userService.getEmisorConfig();
        if (emisorResponse.data) {
          const config = emisorResponse.data;
          setEmisorForm({
            rfc: config.rfc || '',
            nombre: config.nombre || '',
            nombreComercial: config.nombreComercial || '',
            regimenFiscal: config.regimenFiscal || '',
            codigoPostal: config.codigoPostal || '',
            emailFacturacion: config.emailFacturacion || '',
            telefonoFacturacion: config.telefonoFacturacion || '',
            calle: config.calle || '',
            numeroExterior: config.numeroExterior || '',
            numeroInterior: config.numeroInterior || '',
            colonia: config.colonia || '',
            ciudad: config.ciudad || '',
            estado: config.estado || '',
            pais: config.pais || 'México',
            receiptMessage: config.receiptMessage || '¡Gracias por su compra!',
            receiptWidth: config.receiptWidth || '58mm'
          });

          // Obtener swConfig desde emisorConfig
          if (config.sw_config) {
            setSwInfo(config.sw_config);
            if (config.sw_config.swResponse) {
              setSwResponse(config.sw_config.swResponse);
            }
          }
        }
      } catch (err) {
        // Emisor config no existe aún, es opcional
      }
    } catch (err) {
      setError('Error cargando información del usuario');
      toast.error('Error cargando información del usuario');
    } finally {
      setLoading(false);
    }
  };

  const handleUserChange = (e) => {
    const { name, value } = e.target;
    setUserForm(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleEmisorChange = (e) => {
    const { name, value } = e.target;
    setEmisorForm(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (userForm.rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(userForm.rfc)) {
        throw new Error('Formato de RFC inválido');
      }

      await userService.updateCurrentUser({
        fullName: userForm.fullName,
        rfc: userForm.rfc || undefined
      });

      setSuccess('Perfil actualizado correctamente');
      toast.success('Perfil actualizado correctamente');
      setTimeout(() => setSuccess(''), 3000);
      loadUserData();
    } catch (err) {
      setError(err.message || 'Error actualizando perfil');
      toast.error(err.message || 'Error actualizando perfil');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateEmisor = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (!emisorForm.rfc) {
        throw new Error('RFC es requerido');
      }

      if (!emisorForm.nombre) {
        throw new Error('Nombre es requerido');
      }

      if (!emisorForm.codigoPostal) {
        throw new Error('Código postal es requerido');
      }

      // Incluir sw_config si existe
      const configData = {
        ...emisorForm,
        ...(swResponse && { sw_config: swResponse })
      };

      await userService.updateEmisorConfig(configData);

      setSuccess('Configuración de emisor actualizada correctamente');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.message || 'Error actualizando configuración');
    } finally {
      setLoading(false);
    }
  };

  const loadCsdEstado = async () => {
    setCsdCargando(true);
    try {
      setCsdEstado(await obtenerEstadoCsd());
    } catch (err) {
      toast.error(err.message || 'Error consultando el CSD');
    } finally {
      setCsdCargando(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'csd') loadCsdEstado();
    if (activeTab === 'store') loadStore();
  }, [activeTab]);

  const handleSubirCsd = async (e) => {
    e.preventDefault();
    if (!csdCerFile || !csdKeyFile) {
      toast.error('Selecciona los archivos .cer y .key entregados por el SAT');
      return;
    }
    setCsdSubiendo(true);
    try {
      const data = await subirCsd({
        cerFile: csdCerFile,
        keyFile: csdKeyFile,
        password: csdPassword,
      });
      setCsdEstado(data);
      setCsdPassword('');
      setCsdCerFile(null);
      setCsdKeyFile(null);
      e.currentTarget.reset();
      toast.success('CSD guardado y verificado');
    } catch (err) {
      toast.error(err.message || 'Error subiendo el CSD');
    } finally {
      setCsdSubiendo(false);
    }
  };

  // ── Tienda en línea ─────────────────────────────────────────────────
  const loadStore = async () => {
    try {
      setStoreLoading(true);
      const data = await userService.getStore();
      const cfg = data?.data?.config || {};
      setStoreForm({
        slug: data?.data?.slug || '',
        publicUrl: data?.data?.url || '',
        activa: cfg.activa === true,
        nombre: cfg.nombre || '',
        descripcion: cfg.descripcion || '',
        logoUrl: cfg.logoUrl || '',
        entrega: { pickup: cfg.entrega?.pickup !== false, envio: cfg.entrega?.envio === true },
      });
    } catch (err) {
      toast.error(err.message || 'Error cargando la configuración de la tienda');
    } finally {
      setStoreLoading(false);
    }
  };

  const handleSaveStore = async (e) => {
    e.preventDefault();
    setStoreSaving(true);
    try {
      const data = await userService.updateStore({
        slug: storeForm.slug.trim().toLowerCase(),
        activa: storeForm.activa,
        nombre: storeForm.nombre,
        descripcion: storeForm.descripcion,
        logoUrl: storeForm.logoUrl,
        entrega: storeForm.entrega,
      });
      setStoreForm((f) => ({ ...f, publicUrl: data?.data?.url || f.publicUrl, slug: data?.data?.slug || f.slug }));
      toast.success('Configuración de tienda guardada');
    } catch (err) {
      // SLUG_TAKEN / SLUG_RESERVED llegan con mensaje útil del backend.
      toast.error(err.message || 'Error guardando la tienda');
    } finally {
      setStoreSaving(false);
    }
  };

  const setStoreTextField = (key) => (e) =>
    setStoreForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="settings-container">
      <div className="page-title-hero">
        <h1>Configuración</h1>
        <p>Administra tu perfil y configuración de facturación</p>
      </div>

      <div className="settings-content">
        {error && <div className="error-message">{error}</div>}
        {success && <div className="success-message">{success}</div>}

        <div className="tabs-container">
          <div className="tabs">
            <button
              className={`tab-btn ${activeTab === 'profile' ? 'active' : ''}`}
              onClick={() => setActiveTab('profile')}
            >
              Perfil
            </button>
            <button
              className={`tab-btn ${activeTab === 'emisor' ? 'active' : ''}`}
              onClick={() => setActiveTab('emisor')}
            >
              Configuración de Emisor
            </button>
            <button
              className={`tab-btn ${activeTab === 'sw' ? 'active' : ''}`}
              onClick={() => setActiveTab('sw')}
            >
              Portal SW.com.mx
            </button>
            <button
              className={`tab-btn ${activeTab === 'csd' ? 'active' : ''}`}
              onClick={() => setActiveTab('csd')}
            >
              Certificados (CSD)
            </button>
            <button
              className={`tab-btn ${activeTab === 'store' ? 'active' : ''}`}
              onClick={() => setActiveTab('store')}
            >
              Tienda online
            </button>

          </div>

          {/* TAB: PROFILE */}
          {activeTab === 'profile' && (
            <div className="tab-content">
              <div className="card">
                <h2>Información de Perfil</h2>

                <div className="info-grid">
                  <div className="info-item">
                    <label>Usuario</label>
                    <p className="info-value">{user?.username}</p>
                  </div>
                  <div className="info-item">
                    <label>Email</label>
                    <p className="info-value">{user?.email}</p>
                  </div>
                  <div className="info-item">
                    <label>Rol</label>
                    <p className="info-value">{resolveRole(user)}</p>
                  </div>
                  <div className="info-item">
                    <label>Estado</label>
                    <p className="info-value">
                      <span className={`status ${user?.isActive ? 'active' : 'inactive'}`}>
                        {user?.isActive ? 'Activo' : 'Inactivo'}
                      </span>
                    </p>
                  </div>
                  <div className="info-item">
                    <label>Cuenta creada</label>
                    <p className="info-value">
                      {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: EMISOR CONFIG */}
          {activeTab === 'emisor' && (
            <div className="tab-content">
              <div className="card">
                <h2>Configuración de Emisor (CFDI)</h2>
                <p className="section-description">
                  Estos datos se utilizarán para generar facturas electrónicas
                </p>

           

                <form onSubmit={handleUpdateEmisor} className="form-section">
                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="rfc_emisor">RFC del Emisor *</label>
                      <input
                        type="text"
                        id="rfc_emisor"
                        name="rfc"
                        value={emisorForm.rfc}
                        onChange={handleEmisorChange}
                        placeholder="XAXX010101000"
                        maxLength="13"
                        style={{ textTransform: 'uppercase' }}
                        required
                      />
                      <small>Formato: 12-13 caracteres</small>
                    </div>

                    <div className="form-group">
                      <label htmlFor="nombre_emisor">Razon social: *</label>
                      <input
                        type="text"
                        id="nombre_emisor"
                        name="nombre"
                        value={emisorForm.nombre}
                        onChange={handleEmisorChange}
                        placeholder="Mi Empresa SA de CV"
                        required
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="nombreComercial">Nombre Comercial</label>
                    <input
                      type="text"
                      id="nombreComercial"
                      name="nombreComercial"
                      value={emisorForm.nombreComercial}
                      onChange={handleEmisorChange}
                      placeholder="El nombre que aparecerá en el recibo (ej: Mi Restaurante)"
                    />
                    <small>Se mostrará en el recibo térmico si se configura</small>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="regimen">Régimen Fiscal *</label>
                      <select
                        id="regimen"
                        name="regimenFiscal"
                        value={emisorForm.regimenFiscal}
                        onChange={handleEmisorChange}
                        required
                      >
                        <option value="">Selecciona un régimen</option>
                          <option value="601">601 - Regimen General de Personas Morales</option>  
                          <option value="610">612 - Personas Físicas con Actividades Empresariales y Profesionales</option>
                          <option value="626">626 - Regimen Simplificado de Confianza</option>                          
                      </select>
                    </div>

                    <div className="form-group">
                      <label htmlFor="codigoPostal">Código Postal *</label>
                      <input
                        type="text"
                        id="codigoPostal"
                        name="codigoPostal"
                        value={emisorForm.codigoPostal}
                        onChange={handleEmisorChange}
                        placeholder="28001"
                        maxLength="5"
                        required
                      />
                      <small>Código postal del domicilio fiscal</small>
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="emailFacturacion">Email de Facturación</label>
                    <input
                      type="email"
                      id="emailFacturacion"
                      name="emailFacturacion"
                      value={emisorForm.emailFacturacion}
                      onChange={handleEmisorChange}
                      placeholder="facturacion@empresa.com"
                    />
                  </div>

                  <h3 style={{ marginTop: '2rem', marginBottom: '1rem' }}>Dirección Fiscal</h3>

                  <div className="form-group">
                    <label htmlFor="calle">Calle *</label>
                    <input
                      type="text"
                      id="calle"
                      name="calle"
                      value={emisorForm.calle}
                      onChange={handleEmisorChange}
                      placeholder="Avenida Principal"
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="numeroExterior">Número Exterior</label>
                      <input
                        type="text"
                        id="numeroExterior"
                        name="numeroExterior"
                        value={emisorForm.numeroExterior}
                        onChange={handleEmisorChange}
                        placeholder="123"
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="numeroInterior">Número Interior</label>
                      <input
                        type="text"
                        id="numeroInterior"
                        name="numeroInterior"
                        value={emisorForm.numeroInterior}
                        onChange={handleEmisorChange}
                        placeholder="456"
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="colonia">Colonia/Localidad</label>
                    <input
                      type="text"
                      id="colonia"
                      name="colonia"
                      value={emisorForm.colonia}
                      onChange={handleEmisorChange}
                      placeholder="Centro"
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="ciudad">Ciudad</label>
                      <input
                        type="text"
                        id="ciudad"
                        name="ciudad"
                        value={emisorForm.ciudad}
                        onChange={handleEmisorChange}
                        placeholder="Ciudad de México"
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="estado">Estado</label>
                      <input
                        type="text"
                        id="estado"
                        name="estado"
                        value={emisorForm.estado}
                        onChange={handleEmisorChange}
                        placeholder="Ciudad de México"
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="pais">País</label>
                      <input
                        type="text"
                        id="pais"
                        name="pais"
                        value={emisorForm.pais}
                        onChange={handleEmisorChange}
                        placeholder="México"
                      />
                    </div>
                  </div>

                  <h3 style={{ marginTop: '2rem', marginBottom: '1rem' }}>Configuración del Recibo (POS)</h3>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="receiptWidth">Ancho del Recibo</label>
                      <select
                        id="receiptWidth"
                        name="receiptWidth"
                        value={emisorForm.receiptWidth}
                        onChange={handleEmisorChange}
                      >
                        <option value="58mm">58mm - Térmica estándar</option>
                        <option value="80mm">80mm - Térmica grande</option>
                      </select>
                      <small>Tamaño del papel para la impresora térmica</small>
                    </div>

                    <div className="form-group">
                      <label htmlFor="telefonoFacturacion">Teléfono</label>
                      <input
                        type="tel"
                        id="telefonoFacturacion"
                        name="telefonoFacturacion"
                        value={emisorForm.telefonoFacturacion}
                        onChange={handleEmisorChange}
                        placeholder="+52 123 456 7890"
                      />
                      <small>Se mostrará en el recibo térmico</small>
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="receiptMessage">Mensaje del Recibo</label>
                    <textarea
                      id="receiptMessage"
                      name="receiptMessage"
                      value={emisorForm.receiptMessage}
                      onChange={handleEmisorChange}
                      placeholder="¡Gracias por su compra!"
                      rows="3"
                      maxLength="200"
                    />
                    <small>Mensaje que aparecerá al pie del recibo ({emisorForm.receiptMessage?.length || 0}/200 caracteres)</small>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={loading}
                    loading={loading}
                  >
                    {loading ? 'Guardando...' : 'Guardar Configuración'}
                  </Button>
                </form>
              </div>
            </div>
          )}

       

          {/* TAB: CSD — Subida interna del certificado */}
          {activeTab === 'csd' && (
            <div className="tab-content">
              <div className="card">
                <h2>Certificados de Sello Digital (CSD)</h2>
                <p className="section-description">
                  Sube aquí tu CSD del SAT (archivos <code>.cer</code> + <code>.key</code> y su contraseña).
                  Se valida que sean un par vigente y se guarda cifrado en el servidor; al timbrar se usa
                  automáticamente sin pasar por el portal del PAC. Solo puede haber un CSD activo:
                  al subir otro se reemplaza.
                </p>

                {csdCargando ? (
                  <p className="muted">Consultando el CSD guardado…</p>
                ) : csdEstado ? (
                  <div className="sw-info-box" style={{ marginTop: '1.25rem' }}>
                    <h3>
                      CSD guardado{' '}
                      <span className={`status ${csdEstado.vigente ? 'info' : 'warning'}`}>
                        {csdEstado.vigente ? 'Vigente' : 'Vencido'}
                      </span>
                    </h3>
                    <div className="info-grid">
                      <div className="info-item">
                        <label>RFC</label>
                        <p className="info-value font-mono">{csdEstado.rfc}</p>
                      </div>
                      <div className="info-item">
                        <label>No. de certificado</label>
                        <p className="info-value font-mono">{csdEstado.noCertificado}</p>
                      </div>
                      <div className="info-item">
                        <label>Titular</label>
                        <p className="info-value">{csdEstado.subjectName}</p>
                      </div>
                      <div className="info-item">
                        <label>Vigencia</label>
                        <p className="info-value">
                          {csdEstado.validFrom ? new Date(csdEstado.validFrom).toLocaleDateString() : 'N/A'}
                          {' → '}
                          {csdEstado.validTo ? new Date(csdEstado.validTo).toLocaleDateString() : 'N/A'}
                        </p>
                      </div>
                      <div className="info-item">
                        <label>Subido</label>
                        <p className="info-value">
                          {csdEstado.subidoEn ? new Date(csdEstado.subidoEn).toLocaleString() : 'N/A'}
                        </p>
                      </div>
                    </div>
                    {csdEstado.vigente && csdEstado.diasParaVencer <= 60 && (
                      <div className="info-alert" style={{ marginTop: '0.75rem' }}>
                        <strong>⚠️ Tu CSD vence en {csdEstado.diasParaVencer} días.</strong>{' '}
                        Tramita uno nuevo en el SAT y súbelo aquí antes de esa fecha.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="info-alert" style={{ marginTop: '1rem' }}>
                    No hay ningún CSD guardado todavía. Sube el tuyo con el formulario de abajo
                    para poder timbrar CFDI 4.0.
                  </div>
                )}

                <form onSubmit={handleSubirCsd} className="form-section">
                  <h3 style={{ marginBottom: '1rem' }}>
                    {csdEstado ? 'Reemplazar CSD' : 'Subir CSD'}
                  </h3>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="csd_cer">Certificado (.cer) *</label>
                      <input
                        type="file"
                        id="csd_cer"
                        accept=".cer"
                        onChange={(e) => setCsdCerFile(e.target.files?.[0] || null)}
                        required
                      />
                      <small>Máx. 50 KB. Es el certificado público del SAT.</small>
                    </div>

                    <div className="form-group">
                      <label htmlFor="csd_key">Llave privada (.key) *</label>
                      <input
                        type="file"
                        id="csd_key"
                        accept=".key"
                        onChange={(e) => setCsdKeyFile(e.target.files?.[0] || null)}
                        required
                      />
                      <small>Máx. 50 KB. Es la llave del sello digital.</small>
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="csd_password">Contraseña de la llave *</label>
                    <input
                      type="password"
                      id="csd_password"
                      value={csdPassword}
                      onChange={(e) => setCsdPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                    />
                    <small>
                      La que el SAT te pidió al tramitar el sello. Se guarda cifrada en el
                      servidor y no vuelve a mostrarse.
                    </small>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={csdSubiendo || !csdCerFile || !csdKeyFile || !csdPassword}
                    loading={csdSubiendo}
                  >
                    {csdSubiendo ? 'Validando y guardando…' : csdEstado ? 'Reemplazar CSD' : 'Subir CSD'}
                  </Button>
                </form>
              </div>
            </div>
          )}

          {/* TAB: TIENDA EN LÍNEA */}
          {activeTab === 'store' && (
            <div className="tab-content">
              <div className="card">
                <h2>Tienda en línea</h2>
                <p className="section-description">
                  Publica tu catálogo en <code>/tienda/&lt;slug&gt;</code>. Los compradores no necesitan
                  cuenta: el pedido entra a Ventas como origen «customer» y lo facturas después.
                </p>

                {storeLoading ? (
                  <p>Cargando configuración…</p>
                ) : (
                  <form onSubmit={handleSaveStore} className="form-section">
                    <div className="form-group">
                      <label htmlFor="store_slug">Slug de la tienda *</label>
                      <input
                        id="store_slug"
                        value={storeForm.slug}
                        onChange={setStoreTextField('slug')}
                        placeholder="cafelaesquina"
                        maxLength={40}
                        autoComplete="off"
                      />
                      <small>
                        Solo minúsculas, números y guiones (2-40). Es la dirección pública de tu catálogo.
                      </small>
                    </div>

                    <div className="form-group">
                      <label htmlFor="store_nombre">Nombre visible</label>
                      <input
                        id="store_nombre"
                        value={storeForm.nombre}
                        onChange={setStoreTextField('nombre')}
                        placeholder={user?.fullName || 'Nombre de la tienda'}
                        maxLength={120}
                      />
                      <small>Si lo dejas vacío se usa la razón social del emisor.</small>
                    </div>

                    <div className="form-group">
                      <label htmlFor="store_desc">Descripción</label>
                      <textarea
                        id="store_desc"
                        rows={3}
                        value={storeForm.descripcion}
                        onChange={setStoreTextField('descripcion')}
                        maxLength={500}
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="store_logo">Logo (URL)</label>
                      <input
                        id="store_logo"
                        value={storeForm.logoUrl}
                        onChange={setStoreTextField('logoUrl')}
                        placeholder="https://…/logo.png"
                        maxLength={500}
                      />
                    </div>

                    <div className="form-group">
                      <label>Formas de entrega</label>
                      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                        <input
                          type="checkbox"
                          checked={storeForm.entrega.pickup}
                          onChange={(e) => setStoreForm((f) => ({ ...f, entrega: { ...f.entrega, pickup: e.target.checked } }))}
                        />
                        Recogida en tienda
                      </label>
                      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400, marginTop: 6 }}>
                        <input
                          type="checkbox"
                          checked={storeForm.entrega.envio}
                          onChange={(e) => setStoreForm((f) => ({ ...f, entrega: { ...f.entrega, envio: e.target.checked } }))}
                        />
                        Envío a domicilio
                      </label>
                    </div>

                    <div className="form-group">
                      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                        <input
                          type="checkbox"
                          checked={storeForm.activa}
                          onChange={(e) => setStoreForm((f) => ({ ...f, activa: e.target.checked }))}
                        />
                        Tienda abierta al público
                      </label>
                      <small>
                        Con esto apagado, la dirección pública responde «tienda no disponible».
                      </small>
                    </div>

                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                      <Button type="submit" variant="primary" loading={storeSaving} disabled={!storeForm.slug}>
                        Guardar tienda
                      </Button>
                      {storeForm.publicUrl && (
                        <>
                          <a href={storeForm.publicUrl} target="_blank" rel="noopener noreferrer">
                            <Button type="button" variant="secondary">Abrir mi tienda</Button>
                          </a>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              navigator.clipboard?.writeText(window.location.origin + storeForm.publicUrl);
                              toast.success('Enlace copiado');
                            }}
                          >
                            Copiar enlace
                          </Button>
                        </>
                      )}
                    </div>
                  </form>
                )}

                <div className="info-grid" style={{ marginTop: '2rem' }}>
                  <div className="info-item">
                    <label>Qué ve el comprador</label>
                    <p className="info-value" style={{ fontSize: '0.9rem', fontWeight: 400 }}>
                      Nombre, descripción, SKU, precio, imagen y disponibilidad. Nunca se expone el
                      costo, el margen ni el proveedor del producto.
                    </p>
                  </div>
                  <div className="info-item">
                    <label>Cobro</label>
                    <p className="info-value" style={{ fontSize: '0.9rem', fontWeight: 400 }}>
                      No se cobra en línea. El pedido queda «pendiente de facturar» y tú registras el pago.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
