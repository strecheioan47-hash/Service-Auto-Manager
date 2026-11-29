import { Router, type IRouter } from "express";
import healthRouter from "./health";
import garageRouter from "./garage";
import billingRouter from "./billing";
import techniciansRouter from "./technicians";
import appointmentsRouter from "./appointments";
import reportsRouter from "./reports";
import settingsRouter from "./settings";
import teamRouter from "./team";
import inventoryRouter from "./inventory";
import portalRouter from "./portal";
import systemRouter from "./system";
import exportsRouter from "./exports";
import tiresRouter from "./tires";

const router: IRouter = Router();

router.use(healthRouter);
router.use(portalRouter);
router.use(teamRouter);
router.use(garageRouter);
router.use(billingRouter);
router.use(techniciansRouter);
router.use(appointmentsRouter);
router.use(reportsRouter);
router.use(settingsRouter);
router.use(inventoryRouter);
router.use(systemRouter);
router.use(exportsRouter);
router.use(tiresRouter);

export default router;
