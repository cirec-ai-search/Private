import logging
import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from typing import Optional

from app.db.session import get_db

logger = logging.getLogger(__name__)
router = APIRouter()

@router.get("")
async def get_rubber_metrics(
    periodBlock: int = Query(1),
    region: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db)
):
    try:
        # 1. Map frontend period block parameters back to actual years
        target_year = 2025 if periodBlock == 2 else 2024 if periodBlock == 3 else 2026
        
        # 2. Build parameters for strict filtering by year
        sql_params = {"target_year": target_year}
        sql_filters = "WHERE rpl.reporting_year = :target_year"

        if region and region != "All":
            sql_params["region_name"] = region
            sql_filters += " AND rpl.region_name = :region_name"

        # 3. Dynamic query capturing the new producer column explicitly
        query_text = f"""
            SELECT 
                rpl.product_name AS product,
                rpl.region_name AS region,
                rpl.producer_name AS producer,  -- 🌟 FETCH THE NEW PRODUCER FIELD
                json_build_object(
                  'Jan', COALESCE(rpl.jan, 0.0),
                  'Feb', COALESCE(rpl.feb, 0.0),
                  'Mar', COALESCE(rpl.mar, 0.0),
                  'Apr', COALESCE(rpl.apr, 0.0),
                  'May', COALESCE(rpl.may, 0.0),
                  'Jun', COALESCE(rpl.jun, 0.0),
                  'Jul', COALESCE(rpl.jul, 0.0),
                  'Aug', COALESCE(rpl.aug, 0.0),
                  'Sep', COALESCE(rpl.sep, 0.0),
                  'Oct', COALESCE(rpl.oct, 0.0),
                  'Nov', COALESCE(rpl.nov, 0.0),
                  'Dec', COALESCE(rpl.dec, 0.0),
                  'Total', COALESCE(rpl.total_reported, 0.0)
                ) AS months_payload
            FROM public.rubber_production_ledger rpl
            {sql_filters}
            ORDER BY rpl.product_name ASC, rpl.region_name ASC;
        """

        result = await db.execute(text(query_text), sql_params)
        
        rows = []
        for mapping in result.mappings():
            months_data = mapping["months_payload"]
            
            if isinstance(months_data, str):
                try:
                    months_data = json.loads(months_data)
                except Exception:
                    pass

            rows.append({
                "product": str(mapping["product"]),
                "region": str(mapping["region"]),
                "producer": str(mapping["producer"]),  # 🌟 FORWARD PRODUCER TO THE FRONTEND
                "periodBlock": periodBlock,
                "months": months_data
            })

        return {"success": True, "data": rows}

    except Exception as e:
        logger.error(f"🚨 Rubber API Matrix Compilation Failure: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Database Crash: {str(e)}")









