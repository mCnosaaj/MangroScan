import type { SurveySite } from "../types";
import type { Actor } from "./crudService";
import { supabase } from "./supabaseClient";

interface SiteRow {
  site_id:string; site_code:string; name:string; barangay:string|null; city_municipality:string|null;
  province:string|null; area_hectares:number|null; environment_type:string|null; access_notes:string|null;
  status:SurveySite["status"]; center_point:{coordinates?:[number,number]}|null;
  site_boundaries:{boundary_id:string}[]|null; monitoring_plots:{plot_id:string}[]|null;
  site_access_permissions:{status:string}[]|null; created_by:string|null;
}
function entity(row:SiteRow):SurveySite {
  return {id:row.site_id,code:row.site_code,name:row.name,barangay:row.barangay??"",city:row.city_municipality??"",
    province:row.province??"",areaHectares:Number(row.area_hectares??0),environmentType:row.environment_type??"unspecified",
    boundaryDefined:Boolean(row.site_boundaries?.length),monitoringPlots:row.monitoring_plots?.length??0,
    accessNotes:row.access_notes??"",accessPermission:row.site_access_permissions?.[0]?.status??"not recorded",
    status:row.status,longitude:row.center_point?.coordinates?.[0],latitude:row.center_point?.coordinates?.[1],
    createdBy:row.created_by??undefined};
}
export const surveySitesService = {
  async list():Promise<SurveySite[]> {
    const {data,error}=await supabase.from("survey_sites").select("site_id,site_code,name,barangay,city_municipality,province,area_hectares,environment_type,access_notes,status,center_point,created_by,site_boundaries(boundary_id),monitoring_plots(plot_id),site_access_permissions(status)").order("name");
    if(error)throw error; return ((data??[]) as unknown as SiteRow[]).map(entity);
  },
  async create(site:SurveySite,actor:Actor):Promise<void> {
    if(!actor.id)throw new Error("An authenticated user is required.");
    const {data:profile,error:profileError}=await supabase.from("users").select("organization_id").eq("user_id",actor.id).single();
    if(profileError)throw profileError;
    const {error}=await supabase.from("survey_sites").insert({
      site_id:site.id,organization_id:profile.organization_id,site_code:site.code,name:site.name,
      barangay:site.barangay,city_municipality:site.city,province:site.province,area_hectares:site.areaHectares,
      environment_type:site.environmentType,access_notes:site.accessNotes,status:site.status,created_by:actor.id,
      geometry_source:"user_entry",center_point:{type:"Point",coordinates:[site.longitude??123.139,site.latitude??9.0694]},
    });
    if(error)throw error;
  },
};
