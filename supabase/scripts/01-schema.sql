-- Borrador para un proyecto Supabase VACIO, basado en el modelo propuesto
-- de LagunaBus_README/README.md, seccion 3.8. Revisar con el equipo antes
-- de usar con datos reales. Ejecutar una sola vez desde Supabase SQL Editor.

BEGIN;

CREATE TYPE public.profile_role AS ENUM (
  'user',
  'route_admin',
  'application_admin'
);

CREATE TYPE public.account_status AS ENUM (
  'active',
  'deactivated'
);

CREATE TYPE public.data_status AS ENUM (
  'demo',
  'estimado',
  'verificado'
);

CREATE TYPE public.incident_type AS ENUM (
  'bloqueo',
  'choque',
  'desvio',
  'lentitud'
);

CREATE TYPE public.report_status AS ENUM (
  'pendiente',
  'en_revision',
  'confirmado',
  'descartado',
  'resuelto'
);

CREATE TYPE public.admin_alert_status AS ENUM (
  'pendiente',
  'en_revision',
  'confirmada',
  'descartada',
  'resuelta'
);

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  nombre VARCHAR(100),
  estado_cuenta public.account_status NOT NULL DEFAULT 'active',
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.profile_roles (
  profile_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  role public.profile_role NOT NULL,
  fecha_asignacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, role)
);

CREATE TABLE public.routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero VARCHAR(20) UNIQUE,
  nombre VARCHAR(200) NOT NULL CHECK (length(btrim(nombre)) > 0),
  descripcion TEXT,
  tarifa NUMERIC(8, 2) CHECK (tarifa IS NULL OR tarifa >= 0),
  horario_inicio TIME,
  horario_fin TIME,
  frecuencia_minutos INTEGER CHECK (frecuencia_minutos IS NULL OR frecuencia_minutos > 0),
  color_hex VARCHAR(7),
  activo BOOLEAN NOT NULL DEFAULT true,
  route_admin_profile_id UUID REFERENCES public.profiles (id),
  estado_dato public.data_status NOT NULL DEFAULT 'demo',
  fuente_dato TEXT,
  verificado_en TIMESTAMPTZ,
  geometria_original JSONB,
  geometria_actual JSONB,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (estado_dato <> 'verificado' OR verificado_en IS NOT NULL)
);

CREATE TABLE public.stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(200) NOT NULL CHECK (length(btrim(nombre)) > 0),
  latitud DOUBLE PRECISION CHECK (latitud IS NULL OR latitud BETWEEN -90 AND 90),
  longitud DOUBLE PRECISION CHECK (longitud IS NULL OR longitud BETWEEN -180 AND 180),
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  estado_dato public.data_status NOT NULL DEFAULT 'demo',
  fuente_dato TEXT,
  verificado_en TIMESTAMPTZ,
  CHECK ((latitud IS NULL) = (longitud IS NULL)),
  CHECK (estado_dato <> 'verificado' OR verificado_en IS NOT NULL)
);

CREATE TABLE public.route_stops (
  ruta_id UUID NOT NULL REFERENCES public.routes (id) ON DELETE CASCADE,
  parada_id UUID NOT NULL REFERENCES public.stops (id) ON DELETE RESTRICT,
  sentido VARCHAR(30) NOT NULL DEFAULT 'ida',
  orden INTEGER NOT NULL CHECK (orden > 0),
  PRIMARY KEY (ruta_id, sentido, orden),
  UNIQUE (ruta_id, sentido, parada_id)
);

CREATE TABLE public.units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ruta_id UUID NOT NULL REFERENCES public.routes (id),
  numero_economico VARCHAR(50),
  telefono_oficial VARCHAR(30),
  telefono_verificado_en TIMESTAMPTZ,
  telefono_fuente TEXT,
  modelo_3d_url TEXT,
  configuracion_3d JSONB,
  activo BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ruta_id UUID NOT NULL REFERENCES public.routes (id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  calificacion INTEGER NOT NULL CHECK (calificacion BETWEEN 1 AND 5),
  comentario TEXT NOT NULL CHECK (length(btrim(comentario)) > 0),
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_actualizacion TIMESTAMPTZ,
  UNIQUE (ruta_id, usuario_id)
);

CREATE TABLE public.incident_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  ruta_id UUID REFERENCES public.routes (id) ON DELETE RESTRICT,
  parada_id UUID REFERENCES public.stops (id) ON DELETE RESTRICT,
  tipo public.incident_type NOT NULL,
  latitud DOUBLE PRECISION CHECK (latitud IS NULL OR latitud BETWEEN -90 AND 90),
  longitud DOUBLE PRECISION CHECK (longitud IS NULL OR longitud BETWEEN -180 AND 180),
  descripcion TEXT CHECK (descripcion IS NULL OR length(descripcion) <= 2000),
  estado public.report_status NOT NULL DEFAULT 'pendiente',
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  archivado_en TIMESTAMPTZ,
  CHECK (ruta_id IS NOT NULL OR parada_id IS NOT NULL),
  CHECK ((latitud IS NULL) = (longitud IS NULL))
);

CREATE TABLE public.admin_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ruta_id UUID NOT NULL REFERENCES public.routes (id) ON DELETE CASCADE,
  tipo_incidente public.incident_type NOT NULL,
  cantidad_reportes INTEGER NOT NULL CHECK (cantidad_reportes > 0),
  ventana_inicio TIMESTAMPTZ NOT NULL,
  ventana_fin TIMESTAMPTZ NOT NULL,
  estado public.admin_alert_status NOT NULL DEFAULT 'pendiente',
  fecha_generacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  admin_revisor_id UUID REFERENCES public.profiles (id),
  CHECK (ventana_inicio <= ventana_fin)
);

CREATE TABLE public.route_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ruta_id UUID NOT NULL REFERENCES public.routes (id) ON DELETE RESTRICT,
  geometria_anterior JSONB NOT NULL,
  geometria_nueva JSONB NOT NULL,
  motivo TEXT NOT NULL CHECK (length(btrim(motivo)) > 0),
  route_admin_profile_id UUID NOT NULL REFERENCES public.profiles (id),
  fecha_cambio TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_inicio TIMESTAMPTZ NOT NULL,
  fecha_fin TIMESTAMPTZ NOT NULL,
  fecha_restauracion TIMESTAMPTZ,
  CHECK (fecha_inicio < fecha_fin)
);
  
CREATE INDEX routes_route_admin_profile_id_idx
  ON public.routes (route_admin_profile_id);
CREATE INDEX incident_reports_ruta_tipo_fecha_idx
  ON public.incident_reports (ruta_id, tipo, fecha_creacion);
CREATE INDEX incident_reports_parada_tipo_fecha_idx
  ON public.incident_reports (parada_id, tipo, fecha_creacion);
CREATE INDEX reviews_ruta_id_idx
  ON public.reviews (ruta_id);
CREATE INDEX reviews_usuario_id_idx
  ON public.reviews (usuario_id);
CREATE INDEX admin_alerts_ruta_tipo_estado_idx
  ON public.admin_alerts (ruta_id, tipo_incidente, estado);
CREATE UNIQUE INDEX admin_alerts_one_active_per_route_type_idx
  ON public.admin_alerts (ruta_id, tipo_incidente)
  WHERE estado IN ('pendiente', 'en_revision', 'confirmada');

CREATE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id);

  INSERT INTO public.profile_roles (profile_id, role)
  VALUES (NEW.id, 'user');

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_auth_user() TO supabase_auth_admin;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

CREATE FUNCTION public.set_profile_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.fecha_actualizacion := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_profile_updated_at();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_changes ENABLE ROW LEVEL SECURITY;

COMMIT;
