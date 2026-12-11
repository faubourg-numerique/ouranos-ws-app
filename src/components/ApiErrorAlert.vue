<script>
import JsonViewer from "vue-json-viewer";

export default {
    components: {
        JsonViewer
    },
    props: {
        error: {
            type: Object
        }
    }
}
</script>

<template>
    <div class="alert alert-danger">
        <h5 class="alert-heading">{{ Utils.capitalize($t("main.the_api_returned_an_error")) }}</h5>
        <p v-if="error.title" class="mb-0">{{ error.title }}</p>
        <div v-if="error.details">
            <hr>
            <template v-if="Array.isArray(error.details) && error.details[0]?.operationState">
                <div v-for="(detail, index) in error.details" :key="index" class="mb-2 text-break">
                    <strong>{{ detail.status }} · {{ detail.step }} · {{ detail.code }}</strong>
                    <div v-if="detail.message !== error.title">{{ detail.message }}</div>
                    <div v-if="detail.dataServiceAccessId">{{ detail.dataServiceAccessId }}</div>
                    <div v-for="id in detail.affectedDataServiceAccessIds" :key="id">{{ id }}</div>
                    <details>
                        <summary>{{ $t("policy.error_details") }}</summary>
                        <JsonViewer :value="detail" expanded />
                    </details>
                </div>
            </template>
            <JsonViewer v-else :value="error.details" expanded />
        </div>
    </div>
</template>

<style>
.jv-container.jv-light {
    background: transparent !important;
}

.jv-container .jv-code {
    padding: 0 !important;
}
</style>
