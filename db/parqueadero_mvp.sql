BEGIN;

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL, 
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> 0001_usuarios

CREATE TABLE usuarios (
    username VARCHAR(100) NOT NULL, 
    password_hash VARCHAR(60) NOT NULL, 
    rol VARCHAR(8) NOT NULL, 
    PRIMARY KEY (username), 
    CONSTRAINT ck_usuarios_rol CHECK (rol IN ('OPERADOR', 'ADMIN'))
);

INSERT INTO alembic_version (version_num) VALUES ('0001_usuarios') RETURNING alembic_version.version_num;


CREATE TABLE eventos (
    id SERIAL NOT NULL, 
    tipo VARCHAR(16) NOT NULL, 
    placa VARCHAR(20) NOT NULL, 
    confianza FLOAT NOT NULL, 
    sede_id INTEGER NOT NULL, 
    fecha_hora TIMESTAMP WITH TIME ZONE NOT NULL, 
    tipo_vehiculo VARCHAR(12) NOT NULL, 
    barrera VARCHAR(24) NOT NULL, 
    motivo VARCHAR(160) NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT ck_eventos_confianza CHECK (confianza BETWEEN 0 AND 1)
);

UPDATE alembic_version SET version_num='0002_eventos' WHERE alembic_version.version_num = '0001_usuarios';


CREATE TABLE tarifas (
    id SERIAL NOT NULL, 
    tipo_vehiculo VARCHAR(12) NOT NULL, 
    franja VARCHAR(10) NOT NULL, 
    valor INTEGER NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT ck_tarifas_valor CHECK (valor >= 0), 
    CONSTRAINT ck_tarifas_franja CHECK (franja IN ('DIURNA', 'NOCTURNA')), 
    CONSTRAINT uq_tarifas_tipo_franja UNIQUE (tipo_vehiculo, franja)
);

INSERT INTO tarifas (tipo_vehiculo, franja, valor) VALUES ('CARRO', 'DIURNA', 3850);

INSERT INTO tarifas (tipo_vehiculo, franja, valor) VALUES ('CARRO', 'NOCTURNA', 1800);

INSERT INTO tarifas (tipo_vehiculo, franja, valor) VALUES ('MOTO', 'DIURNA', 0);

INSERT INTO tarifas (tipo_vehiculo, franja, valor) VALUES ('MOTO', 'NOCTURNA', 0);

CREATE TABLE cobros (
    id SERIAL NOT NULL, 
    placa VARCHAR(20) NOT NULL, 
    sede_id INTEGER NOT NULL, 
    dia_operativo DATE NOT NULL, 
    tipo_vehiculo VARCHAR(12) NOT NULL, 
    tarifa_id INTEGER NOT NULL, 
    valor INTEGER NOT NULL, 
    estado VARCHAR(12) NOT NULL, 
    creado_en TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT ck_cobros_valor CHECK (valor >= 0), 
    CONSTRAINT uq_cobro_placa_sede_dia UNIQUE (placa, sede_id, dia_operativo), 
    FOREIGN KEY(tarifa_id) REFERENCES tarifas (id)
);

UPDATE alembic_version SET version_num='0003_tarifas_cobros' WHERE alembic_version.version_num = '0002_eventos';


CREATE TABLE pagos (
    id SERIAL NOT NULL, 
    cobro_id INTEGER NOT NULL, 
    valor INTEGER NOT NULL, 
    clave_idempotencia VARCHAR(100) NOT NULL, 
    fecha_hora TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT ck_pagos_valor CHECK (valor >= 0), 
    CONSTRAINT uq_pagos_cobro UNIQUE (cobro_id), 
    CONSTRAINT uq_pagos_clave UNIQUE (clave_idempotencia), 
    FOREIGN KEY(cobro_id) REFERENCES cobros (id)
);

UPDATE alembic_version SET version_num='0004_pagos' WHERE alembic_version.version_num = '0003_tarifas_cobros';


ALTER TABLE eventos ALTER COLUMN placa DROP NOT NULL;

ALTER TABLE eventos ALTER COLUMN tipo_vehiculo DROP NOT NULL;

UPDATE alembic_version SET version_num='0005_lectura_sin_placa' WHERE alembic_version.version_num = '0004_pagos';

CREATE TABLE cupos (
    tipo_vehiculo VARCHAR(12) NOT NULL, 
    capacidad INTEGER NOT NULL, 
    PRIMARY KEY (tipo_vehiculo), 
    CONSTRAINT ck_cupos_capacidad CHECK (capacidad >= 0)
);

INSERT INTO cupos (tipo_vehiculo, capacidad) VALUES ('CARRO', 10);

INSERT INTO cupos (tipo_vehiculo, capacidad) VALUES ('MOTO', 10);

CREATE INDEX ix_eventos_ocupacion ON eventos (sede_id, tipo_vehiculo, placa, id);

UPDATE alembic_version SET version_num='0006_cupos' WHERE alembic_version.version_num = '0005_lectura_sin_placa';


UPDATE cupos SET capacidad=70 WHERE cupos.tipo_vehiculo IN ('CARRO', 'MOTO');

UPDATE alembic_version SET version_num='0007_capacidad_70' WHERE alembic_version.version_num = '0006_cupos';

-- Running upgrade 0007_capacidad_70 -> 0008_lectura_manual

ALTER TABLE eventos ADD COLUMN lectura_manual BOOLEAN DEFAULT false NOT NULL;

ALTER TABLE eventos ADD COLUMN validada_por VARCHAR(100);

ALTER TABLE eventos ADD COLUMN validada_en TIMESTAMP WITH TIME ZONE;

ALTER TABLE eventos ADD COLUMN placa_leida VARCHAR(20);

UPDATE alembic_version SET version_num='0008_lectura_manual' WHERE alembic_version.version_num = '0007_capacidad_70';


CREATE TABLE parametros (
    clave VARCHAR(40) NOT NULL, 
    valor VARCHAR(40) NOT NULL, 
    PRIMARY KEY (clave)
);

INSERT INTO parametros (clave, valor) VALUES ('INICIO_NOCTURNA', '17:30');

UPDATE alembic_version SET version_num='0009_parametros' WHERE alembic_version.version_num = '0008_lectura_manual';

COMMIT;