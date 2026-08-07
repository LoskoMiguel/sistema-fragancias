import express from 'express';
import prisma from '../../db/db.js';
import { authenticateToken as verificarToken } from '../auth.js';
import { toSerializable } from '../../utils/serialize.js';
import agenda from '../../utils/jobs/agenda.js';

const router = express.Router();

router.post("/create", verificarToken, async (req, res) => {
    try {
        const { code, percentage, start_date, end_date } = req.body;

        // Validar que el código no exista ya
        // `code` no está definido como campo único en el esquema, por lo que
        // findUnique fallará. Usamos findFirst para buscar por código.
        const existingCode = await prisma.DiscountCode.findFirst({
            where: { code }
        });

        if (existingCode) {
            return res.status(400).json({ message: "El código de descuento ya existe." });
        }
        const parseDateTime = (input) => {
            const iso = input.replace(" ", "T") + ":00-05:00";
            const date = new Date(iso);
            return isNaN(date) ? null : date;
        };

        const startDate = parseDateTime(start_date);
        const endDate = parseDateTime(end_date);

        if (!startDate || !endDate) {
            return res.status(400).json({ message: "Las fechas proporcionadas no son válidas." });
        }

        if (startDate > endDate) {
            return res.status(400).json({ message: "La fecha de inicio debe ser anterior a la fecha de fin." });
        }

        // Crear el nuevo código de descuento y devolver el id
        const newDiscountCode = await prisma.DiscountCode.create({
            data: {
                code,
                percentage,
                start_date: startDate,
                end_date: endDate,
                is_active: false
            }
        });

        const id_discount_code = newDiscountCode.id;

        await agenda.schedule(startDate.toISOString(), "startDiscountCode", {
            id_discount_code: id_discount_code.toString()
        });
        console.log("Discount code started at: " + startDate.toISOString());

        await agenda.schedule(endDate.toISOString(), "endDiscountCode", {
            id_discount_code: id_discount_code.toString()
        });
        console.log("Discount code ended at: " + endDate.toISOString());

        res.status(201).json(toSerializable(newDiscountCode));
    } catch (error) {
        console.error("Error al crear el código de descuento:", error);
        res.status(500).json({ message: "Error interno del servidor." });
    }
});

router.get("/get_codes", verificarToken, async (req, res) => {
    try {
        const DiscountCodes = await prisma.DiscountCode.findMany();
        res.status(200).json(toSerializable(DiscountCodes));
    } catch (error) {
        console.error("Error al obtener los códigos de descuento:", error);
        res.status(500).json({ message: "Error interno del servidor." });
    }
});

router.put("/update/:id", verificarToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { code, percentage, start_date, end_date } = req.body;

        // Actualizar solamente los campos proporcionados
        const updatedData = {};
        if (code !== undefined) updatedData.code = code;
        if (percentage !== undefined) updatedData.percentage = percentage;

        const parseDateTime = (input) => {
            if (!input) return undefined;
            const iso = input.replace(" ", "T") + ":00-05:00";
            const date = new Date(iso);
            return isNaN(date) ? undefined : date;
        };

        const startDate = parseDateTime(start_date);
        const endDate = parseDateTime(end_date);

        if (startDate) updatedData.start_date = startDate;
        if (endDate) updatedData.end_date = endDate;

        // Validar fechas si ambas están presentes o si se actualiza una y entra en conflicto con la otra (requeriría fetch previo, simplificamos validando si ambas vienen)
        if (startDate && endDate && startDate > endDate) {
             return res.status(400).json({ message: "La fecha de inicio debe ser anterior a la fecha de fin." });
        }
        
        // Si solo viene una fecha, deberíamos validar con la existente en DB, pero por ahora confiamos en el frontend o validamos post-fetch si es crítico.
        // Para hacerlo bien, busquemos el código actual primero si hay fechas involucradas.
        if (startDate || endDate) {
             const currentCode = await prisma.DiscountCode.findUnique({ where: { id: BigInt(id) } });
             if (!currentCode) return res.status(404).json({ message: "Código no encontrado" });
             
             const newStart = startDate || currentCode.start_date;
             const newEnd = endDate || currentCode.end_date;
             
             if (newStart && newEnd && newStart > newEnd) {
                 return res.status(400).json({ message: "La fecha de inicio debe ser anterior a la fecha de fin." });
             }
        }

        const updatedDiscountCode = await prisma.DiscountCode.update({
            // El id es BigInt en el esquema, pasar como BigInt para Prisma
            where: { id: BigInt(id) },
            data: updatedData
        });

        // Reschedule jobs if dates changed
        if (startDate) {
            // Cancelar jobs anteriores para este ID es complejo sin un ID de job único o query.
            // Agenda permite borrar jobs por query.
            await agenda.cancel({ name: 'startDiscountCode', 'data.id_discount_code': updatedDiscountCode.id.toString() });
            await agenda.schedule(updatedDiscountCode.start_date.toISOString(), "startDiscountCode", {
                id_discount_code: updatedDiscountCode.id.toString()
            });
        }

        if (endDate) {
            await agenda.cancel({ name: 'endDiscountCode', 'data.id_discount_code': updatedDiscountCode.id.toString() });
            await agenda.schedule(updatedDiscountCode.end_date.toISOString(), "endDiscountCode", {
                id_discount_code: updatedDiscountCode.id.toString()
            });
        }

        res.status(200).json(toSerializable(updatedDiscountCode));
    } catch (error) {
        console.error("Error al actualizar el código de descuento:", error);
        res.status(500).json({ message: "Error interno del servidor." });
    }
});

router.delete("/delete/:id", verificarToken, async (req, res) => {
    try {
        const { id } = req.params;

        await prisma.DiscountCode.delete({
            // El id es BigInt en el esquema, pasar como BigInt para Prisma
            where: { id: BigInt(id) }
        });

        res.status(200).json({ message: "Código de descuento eliminado correctamente." });
    } catch (error) {
        console.error("Error al eliminar el código de descuento:", error);
        res.status(500).json({ message: "Error interno del servidor." });
    }
});

router.post("/validate", async (req, res) => {
    try {
        const { code } = req.body ?? {};

        if (typeof code !== 'string' || !code.trim()) {
            return res.status(400).json({ message: "Debes proporcionar un código de descuento válido." });
        }

        const normalizedCode = code.trim().toUpperCase();

        const discountCode = await prisma.DiscountCode.findFirst({
            where: {
                code: {
                    equals: normalizedCode,
                    mode: 'insensitive'
                }
            }
        });

        if (!discountCode) {
            return res.status(404).json({ message: "El código proporcionado no existe o ya no está disponible." });
        }

        const percentage = Number(discountCode.percentage);
        if (!Number.isFinite(percentage) || percentage <= 0) {
            return res.status(422).json({ message: "El código no cuenta con un porcentaje válido en este momento." });
        }

        if (!discountCode.is_active) {
            return res.status(422).json({ message: "El código de descuento no está activo." });
        }

        return res.status(200).json(
            toSerializable({
                code: normalizedCode,
                percentage
            })
        );
    } catch (error) {
        console.error("Error al validar el código de descuento:", error);
        res.status(500).json({ message: "Error interno del servidor." });
    }
});

export default router;
