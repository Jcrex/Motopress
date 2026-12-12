---
titulo: Robots en el almacén
nombre: robots-almacen
estilo: suizo
estilos: suizo, noche
publico: equipo de operaciones, sin perfil técnico
objetivo: que aprueben un piloto de tres meses
duracion: 8
---

# Inicio

## portada · portada
Idea: presentar el piloto y a quién afecta.
Notas: Saludo. Esta charla dura ocho minutos y termina con una decisión.
```json
{ "titulo": "Robots en el almacén", "kicker": "operaciones · piloto 2027", "lead": "Tres meses, un pasillo, una decisión" }
```

# Problema

## picking-lento · problema
Idea: el picking manual es el cuello de botella y tiene solución conocida.
```json
{
  "titulo": "El picking nos frena",
  "problema": { "titulo": "Recorridos largos", "texto": "Cada operario camina unos 14 km por turno." },
  "solucion": { "titulo": "El estante viene a ti", "texto": "Robots que llevan la estantería al puesto." },
  "claves": ["menos pasos", "menos errores"],
  "pasos": true
}
```

## coste-hoy · cifra
Idea: el tiempo perdido en desplazamientos es más de un tercio del turno.
```json
{
  "titulo": "Un turno andando",
  "valor": 38, "sufijo": " %", "etiqueta": "del turno en desplazamientos",
  "texto": "Es tiempo que no prepara pedidos.",
  "nota": "Datos de ejemplo"
}
```

# Propuesta

## plan · proceso
Idea: el piloto avanza en tres fases cortas y reversibles.
```json
{
  "titulo": "Tres meses, tres fases",
  "pasos_proceso": [
    { "titulo": "Mes 1", "detalle": "un pasillo, turno de mañana" },
    { "titulo": "Mes 2", "detalle": "dos turnos" },
    { "titulo": "Mes 3", "detalle": "medir y decidir" }
  ],
  "pasos": true
}
```

## resultado-esperado · grafico
Idea: la productividad sube en cuanto el robot entra en el pasillo.
```json
{
  "titulo": "Pedidos por hora",
  "grafico": { "tipo": "columnas", "datos": [["Hoy", 92], ["Mes 1", 118], ["Mes 3", 151]], "unidad": " ped/h" },
  "texto": "La mejora llega en el primer mes.",
  "nota": "Datos de ejemplo"
}
```

## riesgos · checklist
Idea: los riesgos están identificados y tienen dueño.
```json
{
  "titulo": "Riesgos con dueño",
  "items": [
    { "texto": "Formación del turno", "estado": "hecho" },
    { "texto": "Wifi en el pasillo 4", "estado": "revisar" },
    { "texto": "Plan si el robot falla", "estado": "pendiente" }
  ]
}
```

# Cierre

## decision · cierre
Idea: pedir la aprobación del piloto.
```json
{ "titulo": "¿Empezamos en enero?", "lead": "Piloto de 3 meses · pasillo 4" }
```
