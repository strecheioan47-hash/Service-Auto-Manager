import { Router, type IRouter } from "express";
import healthRouter from "./health";
import garageRouter from "./garage";
import billingRouter from "./billing";
import techniciansRouter from "./technicians";
import appointmentsRouter from "./appointments";

const router: IRouter = Router();

router.use(healthRouter);
router.use(garageRouter);
router.use(billingRouter);
router.use(techniciansRouter);
router.use(appointmentsRouter);

export default router;
