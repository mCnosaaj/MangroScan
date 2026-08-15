import assert from "node:assert/strict";
import { createSurveyPlanningApi } from "../src/api/surveyPlanningCore.ts";

const calls=[];
const client={baseUrl:"http://localhost:8000/api/v1",setUnauthorizedHandler(){},async request(path,options={}){calls.push({path,options});return{data:{}};}};
const api=createSurveyPlanningApi(client);
const point={type:"Point",coordinates:[123.139,9.0694]};
const polygon={type:"Polygon",coordinates:[[[123.1,9.0],[123.2,9.0],[123.2,9.1],[123.1,9.0]]]};
const site={site_name:"Banilad",site_code:"BMS-001",province:"Negros Oriental",city_municipality:"Dumaguete",environment_type:"estuarine",center_point:point};
await api.listSites({status:"active",per_page:100});
await api.createSite(site); await api.getSite("site-1"); await api.updateSite("site-1",site);
await api.listBoundaries("site-1");
await api.createBoundary("site-1",{boundary_name:"Main",boundary_type:"survey_area",boundary_geom:polygon,source:"manual"});
await api.updateBoundary("boundary-1",{boundary_name:"Main",boundary_type:"survey_area",boundary_geom:polygon,source:"manual"});
await api.listPlots("site-1");
await api.createPlot("site-1",{plot_code:"P-1",plot_name:"Plot 1",plot_geom:polygon});
assert.deepEqual(calls.map(({path,options})=>[options.method??"GET",path]),[
 ["GET","/sites"],["POST","/sites"],["GET","/sites/site-1"],["PATCH","/sites/site-1"],
 ["GET","/sites/site-1/boundaries"],["POST","/sites/site-1/boundaries"],["PATCH","/boundaries/boundary-1"],
 ["GET","/sites/site-1/plots"],["POST","/sites/site-1/plots"],
]);
assert.deepEqual(calls[1].options.body.center_point.coordinates,[123.139,9.0694]);
assert.deepEqual(calls[5].options.body.boundary_geom.coordinates[0][0],[123.1,9.0]);
console.log("Laravel survey-planning adapter verification passed.");
