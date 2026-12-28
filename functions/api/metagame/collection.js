import { collectionControl } from "../../../server/collection/control.mjs";
export const onRequest = ({ request, env }) => collectionControl(request, env);
