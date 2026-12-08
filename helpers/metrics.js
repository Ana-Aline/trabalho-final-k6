import { Counter, Rate, Trend } from 'k6/metrics';

export const operationDuration = new Trend('ecommerce_operation_duration', true);
export const operationRequests = new Counter('ecommerce_operation_requests');
export const operationSuccess = new Rate('ecommerce_operation_success');
export const operationFailures = new Counter('ecommerce_operation_failures');
