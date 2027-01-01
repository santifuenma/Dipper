// Cuentas inventadas del servidor local. "llena": un mes normal. "pasada": por encima del presupuesto. "vacia": recién creada.
export const ACCOUNTS = ["llena", "pasada", "vacia"].map((id) => ({ id, email: `${id}@dipper.test`, password: "comparar-dipper" }));
