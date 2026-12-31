
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "public": {
          Tables: {
            "admin_audit_logs": {
                  Row: {
                    "action": string,"actor_id": string,"after_data": Json | null,"before_data": Json | null,"created_at": string,"entity_id": string | null,"entity_type": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id": string,"after_data"?: Json | null,"before_data"?: Json | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string,"after_data"?: Json | null,"before_data"?: Json | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: string
                  }
                  Relationships: [

                  ]
                },"articles": {
                  Row: {
                    "content": string | null,"content_html": string | null,"cover_url": string | null,"created_at": string,"excerpt": string | null,"id": string,"is_published": boolean,"published_at": string | null,"slug": string,"title": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string | null,"content_html"?: string | null,"cover_url"?: string | null,"created_at"?: string,"excerpt"?: string | null,"id"?: string,"is_published"?: boolean,"published_at"?: string | null,"slug": string,"title": string,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "content"?: string | null,"content_html"?: string | null,"cover_url"?: string | null,"created_at"?: string,"excerpt"?: string | null,"id"?: string,"is_published"?: boolean,"published_at"?: string | null,"slug"?: string,"title"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"brands": {
                  Row: {
                    "created_at": string,"id": string,"logo_url": string | null,"name": string,"slug": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"logo_url"?: string | null,"name": string,"slug": string,"website_url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"logo_url"?: string | null,"name"?: string,"slug"?: string,"website_url"?: string | null
                  }
                  Relationships: [

                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"image_url": string | null,"is_active": boolean,"name": string,"parent_id": string | null,"slug": string,"sort_order": number,"ui_metadata": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"name": string,"parent_id"?: string | null,"slug": string,"sort_order"?: number,"ui_metadata"?: NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"name"?: string,"parent_id"?: string | null,"slug"?: string,"sort_order"?: number,"ui_metadata"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "code": string,"created_at": string,"discount_type": string,"expires_at": string | null,"id": string,"is_active": boolean,"min_order": number,"value": number,"version": number,"visibility": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"discount_type": string,"expires_at"?: string | null,"id"?: string,"is_active"?: boolean,"min_order"?: number,"value"?: number,"version"?: number,"visibility"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"discount_type"?: string,"expires_at"?: string | null,"id"?: string,"is_active"?: boolean,"min_order"?: number,"value"?: number,"version"?: number,"visibility"?: string | null
                  }
                  Relationships: [

                  ]
                },"favorites": {
                  Row: {
                    "created_at": string,"product_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"product_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"product_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "favorites_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "favorites_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"order_activity_logs": {
                  Row: {
                    "actor_id": string | null,"actor_name_snapshot": string,"actor_type": string,"created_at": string,"event_type": string,"id": string,"metadata": NonNullable<Json>,"new_status": string | null,"order_id": string,"previous_status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"actor_name_snapshot": string,"actor_type": string,"created_at"?: string,"event_type": string,"id"?: string,"metadata"?: NonNullable<Json>,"new_status"?: string | null,"order_id": string,"previous_status"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"actor_name_snapshot"?: string,"actor_type"?: string,"created_at"?: string,"event_type"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"new_status"?: string | null,"order_id"?: string,"previous_status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_activity_logs_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_email_outbox": {
                  Row: {
                    "attempt_count": number,"created_at": string,"email_type": string,"event_id": string,"first_attempt_at": string | null,"id": string,"last_attempt_at": string | null,"last_error_code": string | null,"next_attempt_at": string,"order_id": string,"processing_started_at": string | null,"processing_token": string | null,"provider_message_id": string | null,"recipient": string,"retry_base_attempt_count": number,"retry_until_attempt": number,"sent_at": string | null,"status": string,"template_payload": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_count"?: number,"created_at"?: string,"email_type": string,"event_id": string,"first_attempt_at"?: string | null,"id"?: string,"last_attempt_at"?: string | null,"last_error_code"?: string | null,"next_attempt_at"?: string,"order_id": string,"processing_started_at"?: string | null,"processing_token"?: string | null,"provider_message_id"?: string | null,"recipient": string,"retry_base_attempt_count"?: number,"retry_until_attempt"?: number,"sent_at"?: string | null,"status"?: string,"template_payload": NonNullable<Json>
                  }
                  Update: {
                    "attempt_count"?: number,"created_at"?: string,"email_type"?: string,"event_id"?: string,"first_attempt_at"?: string | null,"id"?: string,"last_attempt_at"?: string | null,"last_error_code"?: string | null,"next_attempt_at"?: string,"order_id"?: string,"processing_started_at"?: string | null,"processing_token"?: string | null,"provider_message_id"?: string | null,"recipient"?: string,"retry_base_attempt_count"?: number,"retry_until_attempt"?: number,"sent_at"?: string | null,"status"?: string,"template_payload"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_email_outbox_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "order_activity_logs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_email_outbox_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_export_logs": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"id": string,"order_count": number,"scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: string,"order_count": number,"scope": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: string,"order_count"?: number,"scope"?: string
                  }
                  Relationships: [

                  ]
                },"order_item_packing_checks": {
                  Row: {
                    "checked_at": string | null,"checked_by": string | null,"checked_quantity": number,"discrepancy_note": string | null,"discrepancy_type": string | null,"id": string,"order_item_id": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_at"?: string | null,"checked_by"?: string | null,"checked_quantity"?: number,"discrepancy_note"?: string | null,"discrepancy_type"?: string | null,"id"?: string,"order_item_id": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "checked_at"?: string | null,"checked_by"?: string | null,"checked_quantity"?: number,"discrepancy_note"?: string | null,"discrepancy_type"?: string | null,"id"?: string,"order_item_id"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_item_packing_checks_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: true
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "id": string,"image_snapshot": string | null,"order_id": string,"price": number,"product_id": string | null,"product_name": string,"quantity": number,"sku_snapshot": string | null,"variant_id": string | null,"variant_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"image_snapshot"?: string | null,"order_id": string,"price": number,"product_id"?: string | null,"product_name": string,"quantity": number,"sku_snapshot"?: string | null,"variant_id"?: string | null,"variant_name"?: string | null
                  }
                  Update: {
                    "id"?: string,"image_snapshot"?: string | null,"order_id"?: string,"price"?: number,"product_id"?: string | null,"product_name"?: string,"quantity"?: number,"sku_snapshot"?: string | null,"variant_id"?: string | null,"variant_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_notes": {
                  Row: {
                    "author_id": string | null,"author_name_snapshot": string,"content": string,"created_at": string,"id": string,"order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name_snapshot": string,"content": string,"created_at"?: string,"id"?: string,"order_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"author_name_snapshot"?: string,"content"?: string,"created_at"?: string,"id"?: string,"order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_notes_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_payment_confirmations": {
                  Row: {
                    "actor_name_snapshot": string,"amount": number,"confirmation_source": string,"confirmed_at": string,"confirmed_by": string | null,"created_at": string,"id": string,"order_id": string,"payment_method": string,"receiving_account_scope": string | null,"transaction_at": string | null,"transaction_reference": string | null,"verification_note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_name_snapshot": string,"amount": number,"confirmation_source"?: string,"confirmed_at"?: string,"confirmed_by"?: string | null,"created_at"?: string,"id"?: string,"order_id": string,"payment_method": string,"receiving_account_scope"?: string | null,"transaction_at"?: string | null,"transaction_reference"?: string | null,"verification_note"?: string | null
                  }
                  Update: {
                    "actor_name_snapshot"?: string,"amount"?: number,"confirmation_source"?: string,"confirmed_at"?: string,"confirmed_by"?: string | null,"created_at"?: string,"id"?: string,"order_id"?: string,"payment_method"?: string,"receiving_account_scope"?: string | null,"transaction_at"?: string | null,"transaction_reference"?: string | null,"verification_note"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_payment_confirmations_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_shipments": {
                  Row: {
                    "carrier_name": string,"created_at": string,"created_by": string | null,"delivered_at": string | null,"delivery_kind": string,"estimated_delivery_at": string | null,"handed_over_at": string,"id": string,"internal_note": string | null,"order_id": string,"tracking_number": string | null,"tracking_url": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "carrier_name": string,"created_at"?: string,"created_by"?: string | null,"delivered_at"?: string | null,"delivery_kind": string,"estimated_delivery_at"?: string | null,"handed_over_at"?: string,"id"?: string,"internal_note"?: string | null,"order_id": string,"tracking_number"?: string | null,"tracking_url"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "carrier_name"?: string,"created_at"?: string,"created_by"?: string | null,"delivered_at"?: string | null,"delivery_kind"?: string,"estimated_delivery_at"?: string | null,"handed_over_at"?: string,"id"?: string,"internal_note"?: string | null,"order_id"?: string,"tracking_number"?: string | null,"tracking_url"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_shipments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address": string,"cancellation_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"confirmed_at": string | null,"coupon_code": string | null,"created_at": string,"customer_name": string,"delivered_at": string | null,"discount": number,"email": string | null,"guest_proof_hash": string | null,"guest_session_hash": string | null,"id": string,"idempotency_key": string | null,"inventory_status": string,"lookup_code": string,"note": string | null,"packed_at": string | null,"packed_by": string | null,"packing_at": string | null,"payment_bank_snapshot": Json | null,"payment_method": string,"payment_reference": string | null,"payment_reported_at": string | null,"payment_status": string,"phone": string,"request_hash": string | null,"shipped_at": string | null,"shipping_fee": number,"shipping_method_id": string | null,"status": string,"subtotal": number,"total": number,"updated_at": string | null,"user_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"confirmed_at"?: string | null,"coupon_code"?: string | null,"created_at"?: string,"customer_name": string,"delivered_at"?: string | null,"discount"?: number,"email"?: string | null,"guest_proof_hash"?: string | null,"guest_session_hash"?: string | null,"id"?: string,"idempotency_key"?: string | null,"inventory_status"?: string,"lookup_code": string,"note"?: string | null,"packed_at"?: string | null,"packed_by"?: string | null,"packing_at"?: string | null,"payment_bank_snapshot"?: Json | null,"payment_method": string,"payment_reference"?: string | null,"payment_reported_at"?: string | null,"payment_status"?: string,"phone": string,"request_hash"?: string | null,"shipped_at"?: string | null,"shipping_fee"?: number,"shipping_method_id"?: string | null,"status"?: string,"subtotal"?: number,"total"?: number,"updated_at"?: string | null,"user_id"?: string | null,"version"?: number
                  }
                  Update: {
                    "address"?: string,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"confirmed_at"?: string | null,"coupon_code"?: string | null,"created_at"?: string,"customer_name"?: string,"delivered_at"?: string | null,"discount"?: number,"email"?: string | null,"guest_proof_hash"?: string | null,"guest_session_hash"?: string | null,"id"?: string,"idempotency_key"?: string | null,"inventory_status"?: string,"lookup_code"?: string,"note"?: string | null,"packed_at"?: string | null,"packed_by"?: string | null,"packing_at"?: string | null,"payment_bank_snapshot"?: Json | null,"payment_method"?: string,"payment_reference"?: string | null,"payment_reported_at"?: string | null,"payment_status"?: string,"phone"?: string,"request_hash"?: string | null,"shipped_at"?: string | null,"shipping_fee"?: number,"shipping_method_id"?: string | null,"status"?: string,"subtotal"?: number,"total"?: number,"updated_at"?: string | null,"user_id"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_shipping_method_id_fkey"
      columns: ["shipping_method_id"]
isOneToOne: false
      referencedRelation: "shipping_methods"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [

                  ]
                },"price_tiers": {
                  Row: {
                    "id": string,"min_qty": number,"price": number,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"min_qty": number,"price": number,"variant_id": string
                  }
                  Update: {
                    "id"?: string,"min_qty"?: number,"price"?: number,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_tiers_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"product_documents": {
                  Row: {
                    "created_at": string,"description": string | null,"document_type": string,"file_size": number | null,"id": string,"product_id": string,"sort_order": number,"title": string,"url": string,"variant_id": string | null,"version": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"document_type": string,"file_size"?: number | null,"id"?: string,"product_id": string,"sort_order"?: number,"title": string,"url": string,"variant_id"?: string | null,"version"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"document_type"?: string,"file_size"?: number | null,"id"?: string,"product_id"?: string,"sort_order"?: number,"title"?: string,"url"?: string,"variant_id"?: string | null,"version"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_documents_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_documents_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_documents_product_id_variant_id_fkey"
      columns: ["product_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["product_id","id"]
    }
                  ]
                },"product_images": {
                  Row: {
                    "alt_text": string | null,"created_at": string,"id": string,"image_type": string,"product_id": string,"sort_order": number,"url": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt_text"?: string | null,"created_at"?: string,"id"?: string,"image_type"?: string,"product_id": string,"sort_order"?: number,"url": string,"variant_id"?: string | null
                  }
                  Update: {
                    "alt_text"?: string | null,"created_at"?: string,"id"?: string,"image_type"?: string,"product_id"?: string,"sort_order"?: number,"url"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "image_variant_product_fk"
      columns: ["product_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["product_id","id"]
    },{
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_relationships": {
                  Row: {
                    "id": string,"product_id": string,"related_product_id": string,"related_variant_id": string | null,"relationship_type": string,"sort_order": number,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"product_id": string,"related_product_id": string,"related_variant_id"?: string | null,"relationship_type": string,"sort_order"?: number,"variant_id"?: string | null
                  }
                  Update: {
                    "id"?: string,"product_id"?: string,"related_product_id"?: string,"related_variant_id"?: string | null,"relationship_type"?: string,"sort_order"?: number,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_relationships_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_relationships_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_relationships_product_id_variant_id_fkey"
      columns: ["product_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["product_id","id"]
    },{
      foreignKeyName: "product_relationships_related_product_id_fkey"
      columns: ["related_product_id"]
isOneToOne: false
      referencedRelation: "product_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_relationships_related_product_id_fkey"
      columns: ["related_product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_relationships_related_product_id_related_variant_i_fkey"
      columns: ["related_product_id","related_variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["product_id","id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "attributes": NonNullable<Json>,"catalog_content": NonNullable<Json>,"compare_at_price": number | null,"created_at": string,"id": string,"is_active": boolean,"is_default": boolean,"low_stock_threshold": number,"min_order_qty": number,"mpn": string | null,"name": string,"price": number,"product_id": string,"quantity_step": number,"specs": NonNullable<Json>,"stock": number
                  }
                  ComputedFields: never
                  Insert: {
                    "attributes"?: NonNullable<Json>,"catalog_content"?: NonNullable<Json>,"compare_at_price"?: number | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"low_stock_threshold"?: number,"min_order_qty"?: number,"mpn"?: string | null,"name": string,"price": number,"product_id": string,"quantity_step"?: number,"specs"?: NonNullable<Json>,"stock"?: number
                  }
                  Update: {
                    "attributes"?: NonNullable<Json>,"catalog_content"?: NonNullable<Json>,"compare_at_price"?: number | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"low_stock_threshold"?: number,"min_order_qty"?: number,"mpn"?: string | null,"name"?: string,"price"?: number,"product_id"?: string,"quantity_step"?: number,"specs"?: NonNullable<Json>,"stock"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "brand_id": string | null,"catalog_content": NonNullable<Json>,"category_id": string | null,"created_at": string,"data_verified": boolean,"datasheet_url": string | null,"description": string | null,"discount_percent": number,"genuineness_evidence": string | null,"id": string,"in_stock": boolean,"is_bestseller": boolean,"is_featured": boolean,"is_genuine": boolean | null,"is_new": boolean,"mpn": string | null,"name": string,"package_contents": NonNullable<Json>,"price_from": number | null,"price_to": number | null,"rating_avg": number,"rating_count": number,"selling_unit": string,"short_spec": string | null,"slug": string,"sold_count": number,"specs": NonNullable<Json>,"status": string,"tags": (string)[],"technical_warnings": NonNullable<Json>,"updated_at": string,"warranty_months": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"catalog_content"?: NonNullable<Json>,"category_id"?: string | null,"created_at"?: string,"data_verified"?: boolean,"datasheet_url"?: string | null,"description"?: string | null,"discount_percent"?: number,"genuineness_evidence"?: string | null,"id"?: string,"in_stock"?: boolean,"is_bestseller"?: boolean,"is_featured"?: boolean,"is_genuine"?: boolean | null,"is_new"?: boolean,"mpn"?: string | null,"name": string,"package_contents"?: NonNullable<Json>,"price_from"?: number | null,"price_to"?: number | null,"rating_avg"?: number,"rating_count"?: number,"selling_unit"?: string,"short_spec"?: string | null,"slug": string,"sold_count"?: number,"specs"?: NonNullable<Json>,"status"?: string,"tags"?: (string)[],"technical_warnings"?: NonNullable<Json>,"updated_at"?: string,"warranty_months"?: number
                  }
                  Update: {
                    "brand_id"?: string | null,"catalog_content"?: NonNullable<Json>,"category_id"?: string | null,"created_at"?: string,"data_verified"?: boolean,"datasheet_url"?: string | null,"description"?: string | null,"discount_percent"?: number,"genuineness_evidence"?: string | null,"id"?: string,"in_stock"?: boolean,"is_bestseller"?: boolean,"is_featured"?: boolean,"is_genuine"?: boolean | null,"is_new"?: boolean,"mpn"?: string | null,"name"?: string,"package_contents"?: NonNullable<Json>,"price_from"?: number | null,"price_to"?: number | null,"rating_avg"?: number,"rating_count"?: number,"selling_unit"?: string,"short_spec"?: string | null,"slug"?: string,"sold_count"?: number,"specs"?: NonNullable<Json>,"status"?: string,"tags"?: (string)[],"technical_warnings"?: NonNullable<Json>,"updated_at"?: string,"warranty_months"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "address": string | null,"created_at": string,"full_name": string | null,"id": string,"phone": string | null,"province_code": number | null,"ward_code": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"phone"?: string | null,"province_code"?: number | null,"ward_code"?: number | null
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"phone"?: string | null,"province_code"?: number | null,"ward_code"?: number | null
                  }
                  Relationships: [

                  ]
                },"projects": {
                  Row: {
                    "content": string | null,"content_html": string | null,"cover_url": string | null,"created_at": string,"excerpt": string | null,"id": string,"is_published": boolean,"published_at": string | null,"slug": string,"title": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string | null,"content_html"?: string | null,"cover_url"?: string | null,"created_at"?: string,"excerpt"?: string | null,"id"?: string,"is_published"?: boolean,"published_at"?: string | null,"slug": string,"title": string,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "content"?: string | null,"content_html"?: string | null,"cover_url"?: string | null,"created_at"?: string,"excerpt"?: string | null,"id"?: string,"is_published"?: boolean,"published_at"?: string | null,"slug"?: string,"title"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"reviews": {
                  Row: {
                    "comment": string | null,"created_at": string,"id": string,"is_approved": boolean,"product_id": string,"rating": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string | null,"created_at"?: string,"id"?: string,"is_approved"?: boolean,"product_id": string,"rating": number,"user_id"?: string | null
                  }
                  Update: {
                    "comment"?: string | null,"created_at"?: string,"id"?: string,"is_approved"?: boolean,"product_id"?: string,"rating"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "product_listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_id": string,"role_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_id": string,"role_id": string
                  }
                  Update: {
                    "permission_id"?: string,"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_id_fkey"
      columns: ["permission_id"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [

                  ]
                },"shipping_methods": {
                  Row: {
                    "code": string,"estimate": string,"fee": number,"id": string,"is_active": boolean,"is_test": boolean,"name": string,"regions": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"estimate"?: string,"fee": number,"id"?: string,"is_active"?: boolean,"is_test"?: boolean,"name": string,"regions"?: (string)[]
                  }
                  Update: {
                    "code"?: string,"estimate"?: string,"fee"?: number,"id"?: string,"is_active"?: boolean,"is_test"?: boolean,"name"?: string,"regions"?: (string)[]
                  }
                  Relationships: [

                  ]
                },"sourcing_notification_events": {
                  Row: {
                    "created_at": string,"description": string,"event_type": string,"href": string,"request_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description": string,"event_type"?: string,"href": string,"request_id": string,"title"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"event_type"?: string,"href"?: string,"request_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sourcing_notification_events_request_id_fkey"
      columns: ["request_id"]
isOneToOne: true
      referencedRelation: "sourcing_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"sourcing_request_activity": {
                  Row: {
                    "actor_id": string | null,"actor_name": string,"actor_type": string,"created_at": string,"event_type": string,"fingerprint": string | null,"id": string,"metadata": NonNullable<Json>,"new_status": string | null,"operation_id": string | null,"previous_status": string | null,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"actor_name": string,"actor_type": string,"created_at"?: string,"event_type": string,"fingerprint"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"new_status"?: string | null,"operation_id"?: string | null,"previous_status"?: string | null,"request_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"actor_name"?: string,"actor_type"?: string,"created_at"?: string,"event_type"?: string,"fingerprint"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"new_status"?: string | null,"operation_id"?: string | null,"previous_status"?: string | null,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sourcing_request_activity_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "sourcing_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"sourcing_request_images": {
                  Row: {
                    "created_at": string,"file_size": number,"height": number,"id": string,"intent_id": string,"mime_type": string,"original_filename": string,"original_size": number,"request_id": string | null,"sort_order": number,"storage_path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_size": number,"height": number,"id": string,"intent_id": string,"mime_type": string,"original_filename": string,"original_size": number,"request_id"?: string | null,"sort_order"?: number,"storage_path": string,"width": number
                  }
                  Update: {
                    "created_at"?: string,"file_size"?: number,"height"?: number,"id"?: string,"intent_id"?: string,"mime_type"?: string,"original_filename"?: string,"original_size"?: number,"request_id"?: string | null,"sort_order"?: number,"storage_path"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sourcing_request_images_intent_id_fkey"
      columns: ["intent_id"]
isOneToOne: false
      referencedRelation: "sourcing_upload_intents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sourcing_request_images_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "sourcing_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"sourcing_request_notes": {
                  Row: {
                    "author_id": string | null,"author_name": string,"content": string,"created_at": string,"id": string,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name": string,"content": string,"created_at"?: string,"id"?: string,"request_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"author_name"?: string,"content"?: string,"created_at"?: string,"id"?: string,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sourcing_request_notes_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "sourcing_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"sourcing_requests": {
                  Row: {
                    "additional_requirements": string,"assigned_to": string | null,"closed_at": string | null,"created_at": string,"customer_email": string,"customer_name": string,"customer_phone": string,"description": string,"estimated_budget": number | null,"id": string,"product_name": string,"quantity": number,"reference_url": string,"request_code": string,"search_query": string,"session_hash": string,"source": string,"status": string,"updated_at": string,"user_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "additional_requirements"?: string,"assigned_to"?: string | null,"closed_at"?: string | null,"created_at"?: string,"customer_email"?: string,"customer_name": string,"customer_phone": string,"description"?: string,"estimated_budget"?: number | null,"id"?: string,"product_name"?: string,"quantity": number,"reference_url"?: string,"request_code"?: string,"search_query"?: string,"session_hash": string,"source": string,"status"?: string,"updated_at"?: string,"user_id"?: string | null,"version"?: number
                  }
                  Update: {
                    "additional_requirements"?: string,"assigned_to"?: string | null,"closed_at"?: string | null,"created_at"?: string,"customer_email"?: string,"customer_name"?: string,"customer_phone"?: string,"description"?: string,"estimated_budget"?: number | null,"id"?: string,"product_name"?: string,"quantity"?: number,"reference_url"?: string,"request_code"?: string,"search_query"?: string,"session_hash"?: string,"source"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string | null,"version"?: number
                  }
                  Relationships: [

                  ]
                },"sourcing_upload_intents": {
                  Row: {
                    "cleanup_started_at": string | null,"created_at": string,"expires_at": string,"id": string,"idempotency_key": string,"payload": NonNullable<Json>,"payload_hash": string,"request_id": string | null,"session_hash": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cleanup_started_at"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"idempotency_key": string,"payload": NonNullable<Json>,"payload_hash": string,"request_id"?: string | null,"session_hash": string,"user_id"?: string | null
                  }
                  Update: {
                    "cleanup_started_at"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"idempotency_key"?: string,"payload"?: NonNullable<Json>,"payload_hash"?: string,"request_id"?: string | null,"session_hash"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sourcing_upload_intents_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "sourcing_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"spec_definitions": {
                  Row: {
                    "allowed_values": NonNullable<Json>,"category_id": string | null,"data_type": string,"group_name": string | null,"id": string,"is_filterable": boolean,"is_highlighted": boolean,"is_required": boolean,"key": string,"label": string,"sort_order": number,"unit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allowed_values"?: NonNullable<Json>,"category_id"?: string | null,"data_type"?: string,"group_name"?: string | null,"id"?: string,"is_filterable"?: boolean,"is_highlighted"?: boolean,"is_required"?: boolean,"key": string,"label": string,"sort_order"?: number,"unit"?: string | null
                  }
                  Update: {
                    "allowed_values"?: NonNullable<Json>,"category_id"?: string | null,"data_type"?: string,"group_name"?: string | null,"id"?: string,"is_filterable"?: boolean,"is_highlighted"?: boolean,"is_required"?: boolean,"key"?: string,"label"?: string,"sort_order"?: number,"unit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "spec_definitions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "assigned_at": string,"assigned_by": string | null,"role_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"role_id": string,"user_id": string
                  }
                  Update: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"role_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "product_listings": {
                  Row: {
                    "brand_id": string | null,"brand_name": string | null,"brand_slug": string | null,"category_id": string | null,"category_name": string | null,"category_slug": string | null,"created_at": string | null,"datasheet_url": string | null,"description": string | null,"id": string | null,"in_stock": boolean | null,"is_bestseller": boolean | null,"is_featured": boolean | null,"is_genuine": boolean | null,"is_new": boolean | null,"name": string | null,"price_from": number | null,"price_to": number | null,"rating_avg": number | null,"rating_count": number | null,"short_spec": string | null,"slug": string | null,"sold_count": number | null,"specs": Json | null,"status": string | null,"updated_at": string | null,"warranty_months": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "admin_bulk_order_item":
{ Args: { "p_action": string,"p_id": string,"p_version": number }; Returns: Json
                           },
"admin_mutate_order":
{ Args: { "p_action": string,"p_id": string,"p_payload": Json,"p_version": number }; Returns: Json
                           },
"admin_mutate_sourcing":
{ Args: { "p_action": string,"p_id": string,"p_operation": string,"p_payload": Json,"p_version": number }; Returns: Json
                           },
"admin_order_detail":
{ Args: { "p_id": string }; Returns: Json
                           },
"admin_create_store_order":
{ Args: { "p_request": Json }; Returns: string
                           },
"admin_store_order_catalog":
{ Args: { "p_search": string,"p_variant_ids"?: string[] }; Returns: Json
                           },
"admin_order_documents":
{ Args: { "p_ids": (string)[],"p_kind": string }; Returns: Json
                           },
"admin_order_export":
{ Args: { "p_filters": Json,"p_ids": (string)[],"p_max_items"?: number,"p_max_orders"?: number,"p_search": string }; Returns: Json
                           },
"admin_order_history":
{ Args: { "p_id": string,"p_kind": string,"p_offset"?: number }; Returns: Json
                           },
"admin_order_list":
{ Args: { "p_filters": Json,"p_search"?: string }; Returns: Json
                           },
"admin_order_operations":
{ Args: { "p_action": string,"p_id": string,"p_payload": Json,"p_version": number }; Returns: Json
                           },
"admin_order_p1":
{ Args: { "p_id": string,"p_offset"?: number }; Returns: Json
                           },
"admin_product_export":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_save_product":
{ Args: { "p_expected_updated_at": string,"p_product": Json,"p_product_id": string,"p_variants": Json }; Returns: string
                           },
"admin_sourcing_detail":
{ Args: { "p_id": string,"p_offset"?: number }; Returns: Json
                           },
"admin_sourcing_image":
{ Args: { "p_id": string }; Returns: string
                           },
"admin_sourcing_list":
{ Args: { "p_filters": Json,"p_search"?: string }; Returns: Json
                           },
"admin_submit_order_packing":
{ Args: { "p_checks": Json,"p_id": string,"p_version": number }; Returns: Json
                           },
"admin_update_inventory":
{ Args: { "p_changes": Json }; Returns: number
                           },
"begin_sourcing_submission":
{ Args: { "p_hash"?: string,"p_key": string,"p_payload"?: Json,"p_session": string,"p_user"?: string }; Returns: Json
                           },
"cancel_order":
{ Args: { "p_actor_user": string,"p_code": string,"p_proof_hash": string,"p_session_hash": string }; Returns: Json
                           },
"catalog_search":
{ Args: { "p_category"?: string,"p_filters"?: Json,"p_page"?: number,"p_page_size"?: number,"p_query"?: string,"p_sort"?: string }; Returns: Json
                           },
"category_descendant_ids":
{ Args: { "root_id": string }; Returns: string[]
                           },
"category_is_visible":
{ Args: { "p_id": string }; Returns: boolean
                           },
"claim_order_email_jobs":
{ Args: { "p_limit"?: number,"p_max_attempts"?: number }; Returns: Json
                           },
"claim_sourcing_cleanup":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"complete_order_email_job":
{ Args: { "p_error": string,"p_id": string,"p_max_attempts"?: number,"p_provider_id": string,"p_retryable": boolean,"p_token": string }; Returns: boolean
                           },
"consume_rate_limit":
{ Args: { "p_bucket": string,"p_limit": number,"p_seconds": number }; Returns: boolean
                           },
"create_order":
{ Args: { "p_actor_user": string,"p_allow_test"?: boolean,"p_guest_proof_hash": string,"p_guest_session_hash": string,"p_payment_config"?: Json,"p_request": Json }; Returns: Json
                           },
"customer_sourcing_detail":
{ Args: { "p_id": string,"p_session"?: string,"p_user"?: string }; Returns: Json
                           },
"customer_sourcing_image":
{ Args: { "p_id": string,"p_session"?: string,"p_user"?: string }; Returns: string
                           },
"customer_sourcing_list":
{ Args: { "p_page"?: number }; Returns: Json
                           },
"finalize_sourcing_submission":
{ Args: { "p_hash"?: string,"p_images"?: (string)[],"p_intent": string,"p_session": string,"p_user"?: string }; Returns: string
                           },
"get_order":
{ Args: { "p_actor_user": string,"p_code": string,"p_proof_hash": string,"p_session_hash": string }; Returns: Json
                           },
"has_permission":
{ Args: { "p_permission": string }; Returns: boolean
                           },
"list_checkout_vouchers":
{ Args: { "p_actor_user"?: string }; Returns: Json
                           },
"manage_vouchers":
{ Args: { "p_action": string,"p_data": Json }; Returns: Json
                           },
"prepare_order_email_job":
{ Args: { "p_content": Json,"p_id": string,"p_token": string }; Returns: Json
                           },
"prune_order_email_jobs":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"publish_product":
{ Args: { "p_product_id": string }; Returns: undefined
                           },
"quote_checkout":
{ Args: { "p_actor_user"?: string,"p_allow_test"?: boolean,"p_request": Json }; Returns: Json
                           },
"recompute_product_stats":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_staged_sourcing_image":
{ Args: { "p_image"?: string,"p_intent": string,"p_session": string,"p_user"?: string }; Returns: string
                           },
"report_bank_transfer":
{ Args: { "p_actor_user": string,"p_code": string,"p_proof_hash": string,"p_session_hash": string }; Returns: Json
                           },
"sourcing_new_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"sourcing_upload_context":
{ Args: { "p_intent": string,"p_session": string,"p_user"?: string }; Returns: boolean
                           },
"stage_sourcing_image":
{ Args: { "p_image"?: string,"p_intent": string,"p_max_bytes"?: number,"p_meta"?: Json,"p_session": string,"p_user"?: string }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {

          }
        }
} as const
