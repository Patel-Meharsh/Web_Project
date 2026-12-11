import {
  createRecurringRuleInput,
  updateRecurringRuleInput,
  recurringRuleOutput,
  recurringRulesOutput,
} from "@cashflow/shared";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AppDeps, AppEnv } from "../context";
import { badRequest, validate } from "../http";
import { localDateString, nextRecurringAt, recurringIdempotencyKey, recurringLabel, zonedDateTime, type RecurringSchedule } from "../recurring";

const updateInput = updateRecurringRuleInput;
